const session = require("express-session");
var cookieParser = require("cookie-parser");
const moment = require('moment-timezone');
const fs = require("fs");
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const app = express();
const router = express.Router();
var sqlite3 = require("sqlite3").verbose();
var db = new sqlite3.Database("./db/employee.db");
const func = require("./captchaService.js");

db.run(
  "CREATE TABLE IF NOT EXISTS user(name TEXT, username TEXT, password TEXT, api_key TEXT, counter INTEGER)"
);

const port = 1122;
const base_path = `http://localhost:${port}/`;
// const base_path = `http://142.11.216.70:${port}/`;
var public_folder = "public/";
const SITE_URL = "https://cnic.sims.pk/";
const MAX_BATCH_REQUEST = 50;

app.use(cors());
var complete_status = {};
app.use(express.static("public"));
app.use(cookieParser());
app.use(session({ secret: "Shh, its a secret!" }));
app.set("view engine", "ejs");

// Increase payload size limit in Express
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));


router.get("/", (req, res) => {
  if (req.session.loggedIn) {
    return res.redirect("/home");
  }
  res.render(__dirname + "/public/index", { message: "" });
});

router.post("/authentication", (req, res) => {
  db.serialize(() => {
    var username = req.body.username;
    var password = req.body.password;
    db.get(
      "SELECT ROWID,* FROM user WHERE username = ? AND password = ? ",
      [username, password],
      function (err, row) {
        var message = err ? err.message : "";
        if (row) {
          req.session.loggedIn = true;
          req.session.name = row.name;
          req.session.username = row.username;
          req.session.uid = row.ROWID;
          req.session.counter = row.counter;
          req.session.api_key = row.api_key;
          req.session.save();
          return res.redirect("/home");
        } else {
          res.render(__dirname + "/public/index", {
            message: "Invalid username and password",
          });
        }
      }
    );
  });
});

router.get("/home", (req, res) => {
  if (req.session.loggedIn) {
    res.render(__dirname + "/public/home", {
      message: "",
      file_path: "",
      failed_path: "",
      counter: req.session.counter,
    });
  } else {
    return res.redirect("/");
  }
});

router.post("/home", function (req, res) {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }

  const username = req.session.username;
  const useremail = req.session.api_key;
  const start_time = current_time();
  var cnic_number = Array.from(
    new Set(
      req.body.cnic_number
        .split("\n") // Split by new lines
        .map((cnic) => cnic.trim()) // Trim each CNIC
        .filter((cnic) => cnic) // Remove empty strings
    )
  );
  const public_success = public_folder + username + ".csv";
  const public_failed = public_folder + username + "_failed.csv";
  try {
    fs.unlinkSync(public_success);
    fs.unlinkSync(public_failed);
  } catch (e) {}
  complete_status[username] = {
    status: false,
    total: cnic_number.length,
    process: 0,
  };
  const total_counter = cnic_number.length + req.session.counter;
  const file_path = base_path + username + ".csv";
  const failed_path = base_path + username + "_failed.csv";

  if (cnic_number.length > 0) {
    console.log("CNIC uploaded:",total_counter);
    set_counter(total_counter, req.session.username);
    req.session.counter = total_counter;
    req.session.save();

    const obj = [
      "CNIC",
      "Jazz Voice",
      "Jazz Data",
      "Telenor Voice",
      "Telenor Data",
      "Ufone Voice",
      "Ufone Data",
      "Zong Voice",
      "Zong Data",
      "Warid Voice",
      "Warid Data",
      "TOTAL Voice",
      "Total Data",
      "Total",
    ];
    write_file(obj, username, "");
    write_file(["CNIC", "MESSAGE"], username, "_failed");
    processCnicNumbers(cnic_number, username, () => {
      const message = `<h1>Hi ${username}</h1>
          <p>SIM process has been completed, Please check the attachment with success and failed CNIC information.</p>
          <p>Start Time: ${start_time} <br /> End Time: ${current_time()} </p>`;
        console.log("CNIC completed:", message);

      func.sendEmail(useremail, "CNIC Based SIM Info Attachment", message, [
        {
          filename: `${username}.csv`,
          path: public_success,
        },
        {
          filename: `${username}_failed.csv`,
          path: public_failed,
        },
      ]);
    });
  }
  res.render(__dirname + "/public/home", {
    counter: total_counter,
    message: "Wait data inprogress total:" + cnic_number.length,
    file_path,
    failed_path,
  });
});

async function processCnicNumbers(cnic_number, username, completionCallback) {
  // Function to process a single CNIC
  async function processCnic(cnic) {
    if (cnic.length === 13) {
      try {
        await process_url(cnic, username); // Assuming process_url is an async function
      } catch (error) {
        console.error("Error processing URL:", error);
        await write_file([cnic, "Processing Error"], username, "_failed");
      }
    } else {
      await write_file([cnic, "Invalid CNIC"], username, "_failed");
    }
  }

  // Function to process a batch of CNICs
  async function processBatch(batch) {
    console.log("Batch CNIC Request:", current_time(), batch.length);
    const promises = batch.map((cnic) => processCnic(cnic));
    await Promise.allSettled(promises); // Use Promise.allSettled to prevent early termination
  }

  try {
    // Process the CNICs in batches
    for (let i = 0; i < cnic_number.length; i += MAX_BATCH_REQUEST) {
      const batch = cnic_number.slice(i, i + MAX_BATCH_REQUEST);
      await processBatch(batch);
    }
  } catch (error) {
    console.error("Error in processing CNIC numbers:", error);
  } finally {
    // Ensure that completionCallback is always called
    completionCallback();
  }
}

router.get("/logout", (req, res) => {
  req.session.destroy((err) => {
    res.redirect("/");
  });
});

//CRUD for mmeber
router.get("/user", (req, res) => {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }
  db.serialize(() => {
    db.all("SELECT ROWID,* FROM user", [], function (err, row) {
      var message = err ? err.message : "";
      res.render(__dirname + "/public/user", { users: row, message: message });
    });
  });
});

app.get("/user/edit/:id", function (req, res) {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }
  db.serialize(() => {
    db.get(
      "SELECT ROWID,* FROM user WHERE ROWID = ?",
      [req.params.id],
      function (err, row) {
        var message = err ? err.message : "";
        res.render(__dirname + "/public/user_edit", {
          user: row,
          message: message,
        });
      }
    );
  });
});

app.post("/user/edit/:id", function (req, res) {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }
  db.serialize(() => {
    var param = [
      req.body.name,
      req.body.username,
      req.body.password,
      req.body.api_key || "",
      req.body.counter,
      req.params.id,
    ];
    db.run(
      "UPDATE user SET name = ?,username = ?, password = ?, api_key = ?, counter = ? WHERE ROWID = ?",
      param,
      function (err) {
        var message = err ? err.message : "employee edit successfully";
        res.render(__dirname + "/public/header", { message: message });
      }
    );
  });
});

app.get("/user/add", function (req, res) {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }
  res.render(__dirname + "/public/user_add", { message: "" });
});

app.post("/user/add", function (req, res) {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }
  db.serialize(() => {
    var param = [
      req.body.name,
      req.body.username,
      req.body.password,
      req.body.api_key || "",
      req.body.counter,
    ];
    db.run(
      "INSERT INTO user (name, username, password, api_key, counter) VALUES(?,?,?,?,?)",
      param,
      function (err) {
        var message = err ? err.message : "employee added successfully";
        res.render(__dirname + "/public/header", { message: message });
      }
    );
  });
});

app.get("/user/delete/:id", function (req, res) {
  if (!req.session.loggedIn) {
    return res.redirect("/");
  }
  db.serialize(() => {
    db.run("DELETE FROM user WHERE ROWID =?", [req.params.id], function (err) {
      var message = err ? err.message : "employee deleted successfully";
      res.render(__dirname + "/public/header", { message: message });
    });
  });
});

app.use("/", router);

var server = app.listen(port, function () {
  console.log("Server runing:", base_path);
});
server.setTimeout(120000); // 2 minutes timeout

async function process_url(cnic, username) {
  try {
    const token = await func.solveRecaptcha();
    if (!token) {
      logError(cnic, "Captcha solving failed", username);
      return;
    }
    console.log("Captcha Token Found:",cnic, token);
    const postData = {
      subCnic: cnic,
      "g-recaptcha-response": token,
      Submit: "Submit",
    };
    const res1 = await func.makeRequest(
      "post",
      `${SITE_URL}index.php`,
      postData
    );
    if (!res1.headers.location) {
      logError(cnic, "Site 1 not respond", username);
      return;
    }
    const res2 = await func.makeRequest(
      "get",
      `${SITE_URL}${res1.headers.location}`
    );
    if (!res2.headers.location) {
      logError(cnic, "Site 2 not respond", username);
      return;
    }
    const res3 = await func.makeRequest("get", res2.headers.location);
    if (!res3.headers.location) {
      logError(cnic, "Site 3 not respond", username);
      return;
    }
    processFinalResponse(res3.headers.location, cnic, username);
  } catch (error) {
    console.error("Exception process", cnic, error.message);
    logError(cnic, error.message, username);
  }
  return;
}
// process_url("3220321789999","tariq");
function processFinalResponse(location, cnic, username) {
  const urlParams = new URLSearchParams(location);
  const obj = [
    cnic,
    parseInt(urlParams.get("MV")),
    parseInt(urlParams.get("MD")),
    parseInt(urlParams.get("TV")),
    parseInt(urlParams.get("TD")),
    parseInt(urlParams.get("UV")),
    parseInt(urlParams.get("UD")),
    parseInt(urlParams.get("ZV")),
    parseInt(urlParams.get("ZD")),
    parseInt(urlParams.get("WV")),
    parseInt(urlParams.get("WD")),
    parseInt(urlParams.get("TTV")),
    parseInt(urlParams.get("TTD")),
    parseInt(urlParams.get("TTV")) + parseInt(urlParams.get("TTD")),
  ];
  write_file(obj, username, "");
}
function logError(cnic, message, username) {
  console.log(message);
  write_file([cnic, message], username, "_failed");
}

function write_file(message, username, failed = "") {
  try {
    const file_name = public_folder + username + failed + ".csv";
    const messageStr = Array.isArray(message) ? message.join(",") : message;
    console.log("write_file:",current_time(), file_name, messageStr);
    const obj_outtxt = fs.createWriteStream(file_name, { flags: "a" });
    obj_outtxt.write(messageStr + "\n");
    obj_outtxt.end();
  } catch (e) {
    console.log("write error Error:", e);
  }
}

function set_counter(count, id) {
  db.serialize(() => {
    var param = [count, id];
    db.run(
      "UPDATE user SET counter = ? WHERE username = ?",
      param,
      function (err) {}
    );
  });
}
function current_time() {
  return moment().tz('Asia/Karachi').format();
}
