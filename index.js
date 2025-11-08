require('dotenv').config();
const express = require('express');
const cors = require('cors');
const app = express();

// Include mongoose for mongodb operations
let mongoose = require('mongoose');

// Access dns for url validation
const dns = require('dns');   
const { URL } = require('url'); // Node.js built-in URL parser

// Use body parser middleware for POST form data
let bodyParser = require('body-parser');

// Use body-parser middleware for JSON data
app.use(bodyParser.json());

// Use body-parser middleware for URL-encoded form data
app.use(bodyParser.urlencoded({ extended: false })); // `extended: false` uses the classic encoding method

// Basic Configuration
const port = process.env.PORT || 3000;

app.use(cors());

app.use('/public', express.static(`${process.cwd()}/public`));

app.get('/', function(req, res) {
  res.sendFile(process.cwd() + '/views/index.html');
});

// Connect to MongoDB Atlas database
mongoose.connect(process.env.MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true });
// Define a schema
const shortUrlSchema = new mongoose.Schema({
  short_url: Number,
  url: String
});
// Create model of short url schema
const ShortUrl = mongoose.model("ShortUrl", shortUrlSchema);

// Parse data from POST request
app.post('/api/shorturl', function(req, res) {
  console.log("==POST==");
  console.log(req.body);

  // Set default json response to an error
  let response_json = { "error": 'invalid url' };

  // Check for valid url
  try {
    console.log("==0==");
    const parsedUrl = new URL(req.body.url);
    const hostname = parsedUrl.hostname;

    // Process invalid URL
    if (!hostname) {  
      console.log("==1==");
      console.error('Invalid URL format: Could not extract hostname.');
      return res.json(response_json);
    }

    // Lookup url on DNS
    dns.lookup(hostname, (err, address, family) => {
      // DNS lookup error, return error response
      if (err) {
        console.log("==2==");
        console.error(`DNS lookup error for ${hostname}:`, err);
        return res.json(response_json);
      }
      // URL is valid and in DNS
      if (address) {
        console.log("==3==");
        console.log(`URL '${req.body.url}' is valid (hostname resolves to ${address}).`);
        
        // See if record (document) exists (search for lowercase value??)
        ShortUrl.findOne({url: req.body.url}, (err, urlRecord) => {
          console.log("==findOne==");

          if (err) {  
            console.error(err);
            return res.json(response_json);

          } else {     
            // Record found
            if (urlRecord) {  
              response_json = {original_url: urlRecord.url, short_url: urlRecord.short_url};
              console.log("URL record from db:",response_json);
              return res.json(response_json);

            // Null record returned - not found: add url to collection with unique index = shortened url
            } else {
              // Count records so we can determine next short_url (= next record number)
              console.log("==countDocuments==");
              ShortUrl.countDocuments({}, (err, totalCount) => {
                if (err) {
                  console.log("==AA==");
                  console.error('Error counting db entries');
                  return res.json(response_json);

                } else {
                  console.log("==AB==");
                  console.log('Number of db entries:', totalCount);

                  // Increment counter to store next record
                  totalCount++;

                  // Create model instance (record to store)
                  let newUrlRec = new ShortUrl({
                    url: req.body.url,
                    short_url: totalCount
                  });
                  console.log('Record TO BE SAVED:',req.body.url, totalCount);

                  // Save record and process any errors
                  newUrlRec.save(function(err, data) {
                    if (err) return console.error(err);
                    console.log('record saved:',data)
                  });
                  
                  // Respond with details of the saved record (should probably use .findOne to check it can be extracted)
                  response_json = {original_url: req.body.url, short_url: totalCount};
                  return res.json(response_json);
                }
              });
              console.log("==BB==");
            }
          }
        })
      } else {
        console.log("==4==");
        console.log(`Invalid URL: Hostname '${hostname}' could not be resolved.`);
        return res.json(response_json);
      }
    });
  } catch {   // Invalid URL
    console.log("==5==");
    console.log('Invalid URL format');
    return res.json(response_json);
  }
});

// Listen on /api/shorturl/<short_url>
// -> extract full url from db using short_url and redirect to that url (res.redirect(full_url))
app.get('/api/shorturl/:target_id', function(req, res) {
  // Look for short url in db 
  ShortUrl.findOne({short_url: req.params.target_id}, (err, urlRecord) => {
    if (err) {
      console.error(err);
    } else {
      res.redirect(urlRecord.url);
    }
  });
  
});

// Listen on port (3000)
app.listen(port, function() {
  console.log(`Listening on port ${port}`);
});
