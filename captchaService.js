const axios = require("axios");
const http = require("http");
const https = require('https');
const fs = require("fs");
const request = require("request");
const nodemailer = require("nodemailer");

const SITE_URL = "https://cnic.sims.pk/";
const SITE_KEY = "6Les_w4UAAAAAOgfIKb_659mhlDW2_qJxFH8fN2c";

// Default API key
let API_KEY = "68e352d48fdca0334937cc052afc4287";

// Check if config.json exists to load updated API key from GUI
if(fs.existsSync('./config.json')) {
    try {
        const config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));
        if(config.captcha_key) {
            API_KEY = config.captcha_key;
            console.log("Using updated API Key from config.");
        }
    } catch(err) {
        console.error("Error reading config.json:", err.message);
    }
}

const MAIL_USERNAME = "chwaqarthomas@gmail.com";
const MAIL_PASSWORD = "ggqgfrssbdjkryum";
const axiosInstance = axios.create({
  timeout: 60000,
  httpAgent: new http.Agent({ keepAlive: true }),
  httpsAgent: new https.Agent({ keepAlive: true }),
});

async function submitCaptcha() {
  try {
    const response = await axiosInstance.post(
      "https://ocr.captchaai.com/in.php",
      null,
      {
        params: {
          key: API_KEY, // Ab yeh dynamic key use karega
          method: "userrecaptcha",
          googlekey: SITE_KEY,
          pageurl: SITE_URL,
          json: 1,
        },
      }
    );
    const { status, request } = response.data;
    if (status == 1) {
      return request; // task ID
    } else {
      console.error("Error submitting CAPTCHA:", response.data);
      return null;
    }
  } catch (error) {
    console.error("Error CAPTCHA submission:", error.message);
    return null;
  }
}

async function getCaptchaSolution(taskId) {
  try {
    const url = `https://ocr.captchaai.com/res.php?key=${API_KEY}&action=get&id=${taskId}&json=1`;
    const response = await axiosInstance.get(url);
    const { status, request } = response.data;
    return request; // task ID
  } catch (error) {
    console.error("Error CAPTCHA retrieval:", error.message);
    return null;
  }
}

async function checkSolutionUntilAvailable(taskId) {
  let solution = null;
  while (!solution || solution === "CAPCHA_NOT_READY") {
    solution = await getCaptchaSolution(taskId);
    if (solution == "CAPCHA_NOT_READY") {
      console.log("Solution not ready, Retry again...", taskId, solution);
      await new Promise((resolve) => setTimeout(resolve, 10000));
    } else {
      break;
    }
  }
  return solution;
}

async function solveRecaptcha() {
  const taskId = await submitCaptcha();
  if (taskId) {
    const token = await checkSolutionUntilAvailable(taskId);
    console.log("TARIQ Final:", token);
    return token;
  } else {
    return null;
  }
}

function makeRequest(method, url, form = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      url,
      followRedirect: false,
      form: method === "post" ? form : undefined,
      agent: new https.Agent({
        rejectUnauthorized: false, // Disable certificate verification
      }),
    };
    request[method](options, (err, res, body) => {
      if (err) {
        return reject(err);
      }
      resolve(res);
    });
  });
}

async function sendEmail(to, subject, message, attachments = []) {
  // Create a transporter
  let transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: MAIL_USERNAME, // Your Gmail address
      pass: MAIL_PASSWORD, // Your Gmail password
    },
  });

  // Setup email data
  let mailOptions = {
    from: MAIL_USERNAME, // Sender address
    to: to, // List of receivers
    subject, // Subject line
    html: message, // HTML body
    attachments: attachments,
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      return console.log("Email Error:", error.message);
    }
    console.log("Email sent:", to, info.messageId);
  });
}

module.exports = {
  solveRecaptcha,
  makeRequest,
  sendEmail,
};