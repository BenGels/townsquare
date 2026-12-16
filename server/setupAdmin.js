const readline = require("readline");
const { Writable } = require("stream");
const { AccountError } = require("./accounts");

/** Ask for the first admin account on the console. */
module.exports = async function setupAdmin(accounts) {
  if (accounts.hasAdmin()) return;
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      "There is no admin account yet. " +
        "Please start the server once in a terminal to create one.",
    );
  }
  let isHidden = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!isHidden) process.stdout.write(chunk, encoding);
      callback();
    },
  });
  const rl = readline.createInterface({
    input: process.stdin,
    output,
    terminal: true,
    historySize: 0,
  });
  const cancelled = new Promise((resolve, reject) =>
    rl.once("close", () => reject(new Error("Admin setup was cancelled."))),
  );
  cancelled.catch(() => {});
  const ask = async (question, hidden = false) => {
    // readline can only show the question itself while its output is visible
    if (hidden) process.stdout.write(question);
    isHidden = hidden;
    const answer = await Promise.race([
      new Promise((resolve) => rl.question(hidden ? "" : question, resolve)),
      cancelled,
    ]);
    isHidden = false;
    if (hidden) process.stdout.write("\n");
    return answer;
  };

  console.log("There is no admin account yet. Let's create one.");
  try {
    while (!accounts.hasAdmin()) {
      const username = (await ask("Username: ")).trim();
      const password = await ask("Password (hidden): ", true);
      try {
        accounts.validate(username, password);
        if ((await ask("Repeat password: ", true)) !== password) {
          throw new AccountError("The passwords don't match.");
        }
        await accounts.createAdmin(username, password);
        console.log(`Admin account "${username}" created.`);
      } catch (err) {
        if (!(err instanceof AccountError)) throw err;
        console.log(err.message + " Please try again.\n");
      }
    }
  } finally {
    rl.close();
  }
};
