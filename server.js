'use strict';

// necessary includes 
const path = require('path');
const express = require('express');
const axios = require('axios');

const app = express();

// run on port 3000
const PORT = 3000;


/* ---------- view and middleware setup ---------- */

// ejs templates are in /views
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// parse form bodies (if we add forms later)
app.use(express.urlencoded({ extended: true }));

// static files (css, images, client js) from /public
app.use(express.static(path.join(__dirname, 'public')));


/* ---------- config (simple constants) ---------- */

// supported time ranges for blockchain charts
const TIME_SPANS = ['7days', '30days', '90days', '180days', '1year'];

// short list of countries for holiday lookup
const COUNTRIES = [
    { code: 'US', name: 'United States' },
    { code: 'GB', name: 'United Kingdom' },
    { code: 'CA', name: 'Canada' },
    { code: 'AU', name: 'Australia' },
    { code: 'DE', name: 'Germany' },
    { code: 'FR', name: 'France' },
    { code: 'ES', name: 'Spain' },
    { code: 'IT', name: 'Italy' },
    { code: 'JP', name: 'Japan' },
    { code: 'IN', name: 'India' }
];


/* ---------- helper functions ---------- */

// format a Date into YYYY-MM-DD (server local time) for comparing with holiday dates
function toISODate(date) {

    // get 4 digit year
    const year = date.getFullYear();

    // get moneth (two digits but zero based)
    const month = String(date.getMonth() + 1).padStart(2, '0');

    // get day of month, pad to two
    const day = String(date.getDate()).padStart(2, '0');

    // return in format YYYY-MM-DD
    return `${year}-${month}-${day}`;
}


/* ---------- routes ---------- */

// LANDING PAGE
    // let the user pick the timespan
app.get('/', (req, res) => {
    res.render('index', {

        // pass list of time span constants to template
        spans: TIME_SPANS
    });
});

// RESULTS PAGE (COMBINED VIEW):
    // left side: bitcoin price chart (timespan + current USD price)
    // right side: holiday info for a chosen country/year
app.get('/crypto', async (req, res) => {

    // --- grabbing query parameters:

    // set span read url for ?timespan= but if we dont have one default it to 30days
    let span = req.query.timespan || '30days';
    
    // if not found in our allowed list (TIME_SPANS)
    if (TIME_SPANS.indexOf(span) === -1) {

        // default to 30days
        span = '30days';
    }

    // set symbol to read url for ?symbol= and normal to upper case
    const symbol = (req.query.symbol || 'BTC').toUpperCase();

    // set holiday to read incoming country, set to uppercase, and default to US if empty
    let country = (req.query.country || 'US').toUpperCase();
    
    // check that code is not valid
    if (!COUNTRIES.some(countryVar => countryVar.code === country)) {
        
        // if not valid, default to US
        country = 'US';
    }

    // set year and parse it to a number within range 2000-2100, if empty default to current year
    let year = parseInt(req.query.year || String(new Date().getFullYear()), 10);

    // check for valid year
    if (!Number.isFinite(year) || year < 2000 || year > 2100) {
        
        // if invalid set to current year
        year = new Date().getFullYear();
    }

    // --- ASSEMBLE ENDPOINT URLS

    // chart series for selected timespan
    const chartUrl = 'https://api.blockchain.info/charts/market-price?timespan=' + encodeURIComponent(span) + '&format=json';

    // ticker for current price, read USD.last
    const tickerUrl = 'https://blockchain.info/ticker';

    // Nager.Date public holidays for the selected country/year
    const holidaysUrl = 'https://date.nager.at/api/v3/PublicHolidays/' + year + '/' + country;

    // start trying for all API calls
    try {

        // --- fetch everything in parallel using axios
        const [chartResponse, tickerResponse, holidayResponse] = await Promise.all([

            axios.get(chartUrl), // fetch chart series
            axios.get(tickerUrl), // fetch current ticker
            axios.get(holidaysUrl) // fetch holiday list

        ]);

        // normalize chart data for template
        let series = [];

        // if response exists, and has data, and values in the array
        if (chartResponse && chartResponse.data && Array.isArray(chartResponse.data.values)) {

            // use actual array from endpoint
            series = chartResponse.data.values;
        }

        // read the current USD price from the ticker
        let currentUsd = null;

        // make sure all values have data
        if (tickerResponse && tickerResponse.data && tickerResponse.data.USD && tickerResponse.data.USD.last != null) {
            
            // set to number
            const n = Number(tickerResponse.data.USD.last);

            // if its valid number
            if (!Number.isNaN(n)) {

                // set currentUsd var to the number
                currentUsd = n;
            }
        }


        // -- holidays
        const holidays = Array.isArray(holidayResponse.data) ? holidayResponse.data : [];
        
        // format date as YYYY-MM-DD
        const todayISO = toISODate(new Date());

        // set variable for if there is any holiday TODAY
        const isTodayHoliday = holidays.some(h => h.date === todayISO);

        // set upcoming list of holidays
        const upcoming = holidays
            .filter(h => h.date >= todayISO)   // only today or later
            .slice(0, 8);                      // keep it short in ui

        // -- render the combined page (holidays and BTC chart)
        res.render('crypto', {
            // crypto/chart stuff
            series,
            span,
            spans: TIME_SPANS,
            symbol,
            currentUsd,

            // holiday stuff
            countries: COUNTRIES,
            selectedCountry: country,
            year,
            isTodayHoliday,
            todayISO,
            upcoming
        });

    // handle any error from API stuff above
    } catch (err) {

        // log error
        console.error('[GET /crypto] error:', err.message);

        // redirect to error ejs page
        res.status(502).render('error', { message: 'Could not load data. Try again.' });

    }
});

// 404 catch (anything not matched above)
app.use((req, res) => {
    res.status(404).render('error', { message: 'Page not found.' });
});


/* ---------- server ---------- */
app.listen(PORT, () => {
    console.log(`project 2 running at http://localhost:${PORT}`);
});
