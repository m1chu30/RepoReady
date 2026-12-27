const { spawn } = require("node:child_process");
const child = spawn(require("electron"), process.argv.slice(2), { stdio: "inherit" });
child.once("exit", code => { process.exitCode = code ?? 1; });
