const fs = require('fs');
const { execSync } = require('child_process');

console.log("1. Creating Pro Dashboard (UI) File with Live Logs Fix...");

const dashboardHtml = `
<!DOCTYPE html>
<html>
<head>
    <title>CNIC Advanced Software</title>
    <style>
        body { margin: 0; display: flex; height: 100vh; font-family: 'Segoe UI', sans-serif; overflow: hidden; background: #f4f4f9;}
        #app-frame { flex: 2.5; border: none; background: white; }
        #sidebar { flex: 1; display: flex; flex-direction: column; background: #1e272e; color: #d2dae2; padding: 15px; box-shadow: -3px 0 10px rgba(0,0,0,0.2); z-index: 10;}
        h3 { margin-top: 0; color: #0fbcf9; font-size: 18px; border-bottom: 1px solid #485460; padding-bottom: 10px;}
        .section { margin-bottom: 20px; }
        input { width: 100%; padding: 10px; margin-bottom: 10px; box-sizing: border-box; border-radius: 4px; border: 1px solid #485460; background: #485460; color: white;}
        button { padding: 10px; background: #0fbcf9; color: #1e272e; border: none; cursor: pointer; width: 100%; font-weight: bold; border-radius: 4px; margin-bottom: 10px;}
        button:hover { background: #34e7e4; }
        .btn-reload { background: #05c46b; color: white;}
        .btn-reload:hover { background: #1dd1a1; }
        /* white-space: pre-wrap; is liye lagaya hai taake processing line-by-line show ho */
        #logs { flex: 1; background: #000; color: #0be881; padding: 10px; overflow-y: auto; font-family: monospace; font-size: 13px; border-radius: 4px; border: 1px solid #485460; white-space: pre-wrap;}
        .log-line { margin-bottom: 4px; word-wrap: break-word; }
    </style>
</head>
<body>
    <webview id="app-frame" src="http://localhost:1122"></webview>
    
    <div id="sidebar">
        <div class="section">
            <h3>⚙️ Software Controls</h3>
            <button class="btn-reload" onclick="document.getElementById('app-frame').reload()">🔄 Refresh Website</button>
        </div>
        
        <div class="section">
            <h3>🔑 Update Captcha Key</h3>
            <input type="text" id="apiKey" placeholder="Paste new API key here...">
            <button onclick="saveKey()">💾 Save Key</button>
        </div>

        <h3>📊 Live Process & Results</h3>
        <div id="logs"></div>
    </div>

    <script>
        const { ipcRenderer } = require('electron');
        
        ipcRenderer.on('server-log', (event, message) => {
            const logsDiv = document.getElementById('logs');
            const div = document.createElement('div');
            div.className = 'log-line';
            div.textContent = "> " + message;
            logsDiv.appendChild(div);
            // Auto scroll to bottom taake latest result hamesha samne rahe
            logsDiv.scrollTop = logsDiv.scrollHeight;
        });

        function saveKey() {
            const key = document.getElementById('apiKey').value;
            if(key.trim() !== '') {
                ipcRenderer.send('save-api-key', key);
                alert("Captcha API Key Successfully Saved! Software ab nayi key use karega.");
            } else {
                alert("Please enter a valid key!");
            }
        }
    </script>
</body>
</html>
`;
fs.writeFileSync('dashboard.html', dashboardHtml);
console.log("=> dashboard.html created!\n");


console.log("2. Updating gui.js with Background Process (Fork) method...");
const guiCode = `
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const { fork } = require('child_process');
const path = require('path');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1300,
        height: 800,
        title: "CNIC Pro Software", 
        autoHideMenuBar: true,
        webPreferences: { 
            nodeIntegration: true,
            contextIsolation: false,
            webviewTag: true 
        }
    });
    
    mainWindow.loadFile('dashboard.html'); 

    // Yahan humne aapki original file ko direct chalane k bajaye Background (Child) Process me chalaya hai
    // Is se 100% har chota bara log catch ho jayega
    const serverProcess = fork(path.join(__dirname, 'index.js'), [], { silent: true });

    serverProcess.stdout.on('data', (data) => {
        if (mainWindow && mainWindow.webContents) {
            mainWindow.webContents.send('server-log', data.toString().trim());
        }
    });

    serverProcess.stderr.on('data', (data) => {
        if (mainWindow && mainWindow.webContents) {
            mainWindow.webContents.send('server-log', 'ERROR: ' + data.toString().trim());
        }
    });
}

app.on('ready', createWindow);
app.on('window-all-closed', function () {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.on('save-api-key', (event, key) => {
    try {
        fs.writeFileSync('config.json', JSON.stringify({ captcha_key: key }, null, 2));
        console.log("SUCCESS: Nayi Captcha Key update ho gayi hai!");
    } catch(err) {
        console.log("ERROR: Key save karne me masla - " + err.message);
    }
});
`;
fs.writeFileSync('gui.js', guiCode);
console.log("=> gui.js updated!\n");

try {
    console.log("3. Final .exe software dobara build ho raha hai...");
    execSync('npm run build', {stdio: 'inherit'});
    
    console.log("\\n=======================================================");
    console.log(" MUBARAK HO! Live Processing Results Setup tayyar hai.");
    console.log(" 'dist' folder me jayen aur naye Setup ko install karein.");
    console.log("=======================================================\\n");
} catch (error) {
    console.error("\\nKoi masla pesh aaya:", error.message);
}