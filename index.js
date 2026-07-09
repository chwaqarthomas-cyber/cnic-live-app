const lineReader = require("line-reader");
const fs = require("fs");
const func = require("./captchaService.js");

// Yahan const ko let mein tabdeel kar diya gaya hai taake error na aaye
let delay = 0;
const SITE_URL = "https://cnic.sims.pk/";

lineReader.eachLine("input.txt", function (line, last) {
  var mycnic = line.trim();
  if (mycnic.length == 13) {
    try {
      delay += 1500;
      setTimeout(() => {
        console.log(time() + " CNIC:", line);
        process_url(mycnic);
      }, 1500 + delay);
    } catch (e) {
      console.log("error exception", e);
    }
  }
});

//write text file
try {
  fs.unlinkSync("output.txt");
} catch (e) {}

async function process_url(cnic) {
  try {
    const token = await func.solveRecaptcha();
    if (!token) {
      console.log("Captcha solving failed or not ready");
      return;
    }
    console.log("Token:", token);
    const post_data = {
      subCnic: cnic,
      "g-recaptcha-response": token,
      Submit: "Submit",
    };

    // Step 1: First POST request
    const res1 = await func.makeRequest(
      "post",
      SITE_URL + "index.php",
      post_data
    );
    console.log("TARIQ 1:", res1.headers.location);
    if (res1.headers.location) {
      const res2 = await func.makeRequest(
        "get",
        SITE_URL + res1.headers.location
      );
      console.log("TARIQ 2:", res2.headers.location);
      if (res2.headers.location) {
        const res3 = await func.makeRequest("get", res2.headers.location);
        console.log("TARIQ 3:", res3.headers.location);
        if (res3.headers.location) {
          write_file(res3.headers.location);
        }
      }
    }
  } catch (error) {
    console.error("Exception process", cnic, error);
  }
}

function write_file(message) {
  console.log("write_file:", time(), message);
  var obj_outtxt = fs.createWriteStream("output.txt", { flags: "a" });
  obj_outtxt.write(time() + " " + message + "\n");
  obj_outtxt.end();
}

function time() {
  return new Date().toISOString().slice(11, 19);
}
