import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { exec } from "child_process"; //It executes a command in a shell
import { promisify } from "util"; //we use this to convert the exec function into a promise-based function.It is  a built-in method that converts traditional callback-based functions into promise-based functions
import path from "path";
import fs from "fs";

// this code is used to execute shell commands asynchronously and handle the output and errors in a promise-based manner. The execAsync function is created by promisifying the exec function from the child_process module, allowing us to use async/await syntax for executing shell commands.
const execAsync = promisify(exec);

//This code is the configuration block for your Bash Tool. It sets the "environment" for your AI agent so it knows where to act and how to behave
const WORKING_DIR = path.resolve(process.cwd(), "public/working-dir"); //This line defines the working directory for the Bash Tool. It resolves the absolute path to a folder named "working-dir" located inside the "public" directory of your project. This is where the tool will execute commands and manage files.
const MAX_OUTPUT_CHARS = 8000; //This constant defines the maximum number of characters that can be returned as output from the executed shell commands. It helps to limit the amount of data sent back to the user, preventing overwhelming responses and ensuring that the output remains manageable and relevant.
const CORE_FACTS = ['personal.name', 'personal.location']; //This constant defines an array of core facts that the Bash Tool can access. These facts are likely related to the user's personal information, such as their name and location. The tool can use these facts to provide context or personalize its responses when executing commands or interacting with the user.

const isWindows = process.platform === "win32"; //This line checks the operating system on which the code is running. It sets the isWindows variable to true if the platform is Windows (win32), and false otherwise. This information is used to determine the appropriate shell to use for executing commands, as different operating systems have different default shells.
const SHELL = isWindows ? "cmd.exe" : "/bin/bash";   //This line defines the shell to be used for executing commands based on the operating system. If the platform is Windows, it sets the SHELL variable to "cmd.exe", which is the default command-line interpreter for Windows. If the platform is not Windows (e.g., Linux or macOS), it sets the SHELL variable to "/bin/bash", which is a common shell used in Unix-like systems. This ensures that the correct shell is used for executing commands, depending on the user's operating system.



//this piece if code defines a set of blocked patterns that represent potentially dangerous or harmful shell commands. These patterns are used to prevent the execution of commands that could lead to data loss, system compromise, or other security risks. Each pattern is accompanied by a comment explaining the reason for blocking it.
const BLOCKED_PATTERNS = [
    /rm\s+-rf\s+\/(?!\w)/, // rm
    />\s*\/dev\//,  //this command is used to redirect output to a file or device, and /dev/ is a special directory in Unix-like systems that contains device files. Redirecting output to /dev/ can be dangerous, as it may overwrite important system files or devices. This pattern is blocked to prevent such potentially harmful actions.
    /mkfs/, /dd\s+if=/, /:\(\)\s*\{.*\}/,  //this command is used to create a new filesystem on a storage device, and it can be destructive if used incorrectly. The dd command is used for low-level copying of data, and if= specifies the input file. Both mkfs and dd can be dangerous if used improperly, so they are blocked to prevent accidental data loss or corruption. The :() { ... } pattern is a fork bomb, which is a type of denial-of-service attack that creates a large number of processes to exhaust system resources. This pattern is blocked to prevent such attacks.
    /sudo\s+rm/, /shutdown|reboot|halt/, // sudo :this command allows a permitted user to execute a command as the superuser or another user, as specified by the security policy. The rm command is used to remove files or directories, and using sudo with rm can be dangerous if not done carefully. The shutdown, reboot, and halt commands are used to power off or restart the system, and they can disrupt normal operations if executed unintentionally. These patterns are blocked to prevent accidental or malicious system shutdowns or reboots.
    /curl\s+.*\|\s*(?:bash|sh|zsh)/,  //this command is used to download and execute a script from the internet using curl, and it pipes the output to a shell (bash, sh, or zsh) for execution. This can be dangerous if the script being downloaded is malicious or untrusted. This pattern is blocked to prevent the execution of potentially harmful scripts from external sources.
    /wget\s+.*\|\s*(?:bash|sh|zsh)/,  //this command is similar to the previous one, but it uses wget instead of curl to download the script. Like the previous pattern, this can be dangerous if the script being downloaded is malicious or untrusted. This pattern is blocked to prevent the execution of potentially harmful scripts from external sources.
    /\beval\b/,    //this command is used to evaluate and execute a string as a command in the shell. It can be dangerous if the string being evaluated contains malicious or untrusted code. This pattern is blocked to prevent the execution of potentially harmful commands.
    /base64\s+.*\|\s*(?:bash|sh)/,  //this command is used to decode a base64-encoded string and pipe the output to a shell (bash or sh) for execution. This can be dangerous if the decoded string contains malicious or untrusted code. This pattern is blocked to prevent the execution of potentially harmful commands.
    /(?:^|[;&])\s*\/(?:etc|home|root|usr|var|sys|proc)\b/, // Sandbox escape via absolute paths :this command is used to access system directories such as /etc, /home, /root, /usr, /var, /sys, and /proc. Accessing these directories can be dangerous if done without proper permissions or knowledge, as it may lead to unauthorized access or modification of critical system files. This pattern is blocked to prevent potential security risks associated with accessing sensitive system directories.
];


//Interactive commands are problematic because:They expect a human typing — they don't run and exit cleanly like normal commands. That's why tools that execute shell commands often block or warn against interactive commands
const INTERACTIVE_PATTERNS = [
    /\bnd\s+\/s(?!\s+\/q)/i,
    /\bnpm\s+init\b(?!.*-y)/i,
    /\bapt(?:-get)?\s+install\b(?!.*-y)/i,
    /\bgit\s+commit\b(?!.*-m)/i,
    /\b(?:nano|vim?|vi|emacs|less|more)\b/i,
    /\b(?:python3?|node)\b(?!.*\s+\S+\.)/i,
    /\bssh\b/i,
];

//"Make sure the working folder exists. If it doesn't, create it. If it already exists, don't complain — just move on."
async function ensureWorkingDir() {
    await fs.promises.mkdir(WORKING_DIR, { recursive: true });
}


//This function normalizes shell commands based on the operating system and specific command patterns. It modifies certain commands to ensure they run non-interactively or with default options, preventing prompts that require user input. For example, it adds the `-y` flag to `npm init` and `apt install` commands to automatically accept prompts, and it adds the `/q` flag to `rd /s` on Windows to suppress confirmation prompts.
function normalizeCommand(command: string): string {
    if (isWindows) {
        if (/^rd\s+\/s/i.test(command) && !/\/q/i.test(command))
            return command.replace(/rd\s+\/s/i, "rd /s /q");
    } else {
        if (/npm\s+init(?!\.*-y)/.test(command)) return command + " -y";
        if (/apt(?:-get)?\s+install(?!\.*-y)/.test(command))
            return command.replace(/install/, "install -y");
    }
    return command;
}

//This function truncates the output of executed shell commands to a maximum number of characters defined by MAX_OUTPUT_CHARS. If the output exceeds this limit, it retains the first half and the last half of the output, inserting a message in between indicating how many characters were truncated. This helps manage large outputs and ensures that responses remain concise and relevant.
//This function ensures that if the output exceeds MAX_OUTPUT_CHARS (which we previously set to 8000), it keeps the beginning, keeps the end, and cuts out the "noisy" middle part, letting the AI know exactly how much data was removed.
function truncateOutput(output: string): string {
    if (output.length <= MAX_OUTPUT_CHARS) return output;
    const half = MAX_OUTPUT_CHARS / 2;
    return (
        output.slice(0, half) +
        `\n\n...[truncated ${output.length - MAX_OUTPUT_CHARS} chars]...\n\n` +
        output.slice(-half)
    );
}


export const bashTool = tool(
    async ({ command, timeout }) => {
        await ensureWorkingDir(); // ✅ lazy init

        // Check for blocked commands and return a warning message if any are found.
        for (const pattern of BLOCKED_PATTERNS) {
            if (pattern.test(command))
                return `🚫 Blocked dangerous command: "${command}"`;
        }


        // Check for interactive commands and normalize them if possible. If normalization doesn't change the command, return a warning message.
        for (const pattern of INTERACTIVE_PATTERNS) {
            if (pattern.test(command)) {
                const fixed = normalizeCommand(command);
                if (fixed !== command) {
                    command = fixed;
                } else {
                    return `⚠️ Interactive command detected (may hang): "${command}". Add non-interactive flags.`;
                }
            }
        }

        // Execute the command asynchronously and handle the output and errors.
        const start = Date.now();
        try {
            const { stdout, stderr } = await execAsync(command, {
                cwd: WORKING_DIR,
                timeout: Math.min(Math.max(timeout ?? 20, 5), 120) * 1000, // ✅ min enforced
                maxBuffer: 1024 * 1024 * 2, // ✅ reduced to 2MB
                shell: SHELL,
            });

            // Prepare the output to be returned, including truncation if necessary.
            const out = [];
            if (stdout?.trim()) out.push(`STDOUT:\n${truncateOutput(stdout.trim())}`); // ✅ truncated
            if (stderr?.trim()) out.push(`STDERR (may be normal verbose output):\n${truncateOutput(stderr.trim())}`);

            const result = out.length ? out.join("\n\n") : "✅ Command completed";
            return result;


        }
        //When a terminal command fails (like trying to npm install a package that doesn't exist), you don't want the AI agent to just crash. You want to hand the error back to the AI so it can read the error, realize its mistake, and try again!
        catch (err: any) {

            //This if statement detects that the command was killed by the system and tells the AI: "Hey, your command took too long, so I stopped it."
            if (err.killed || err.signal === "SIGTERM") {
                return `⏰ Command timed out: "${command}"`;
            }

            //This block of code sanitizes the error message by replacing any occurrences of the working directory path with a placeholder. It also prepares a detailed error message that includes the sanitized error message, standard output (STDOUT), and standard error (STDERR) if they are available. The final result is a formatted string that indicates the command failed and provides relevant information for debugging.
            const sanitized = err.message.replace( // ✅ sanitize paths
                new RegExp(WORKING_DIR.replace(/[/\\]/g, '[/\\\\]'), 'g'),
                '[WORKING_DIR]'
            );

            const msg = [sanitized];
            if (err.stdout) msg.push(`STDOUT:\n${truncateOutput(err.stdout)}`);
            if (err.stderr) msg.push(`STDERR:\n${truncateOutput(err.stderr)}`);

            const result = `❌ Command failed:\n${msg.join("\n")}`;
            return result;
        }

    },

    //this part of code defines the metadata for the bashTool, including its name, description, and input schema. The schema specifies that the tool expects a command string and an optional timeout number, with constraints on their lengths and values. This metadata helps users understand how to use the tool and what inputs are required.
    {
  name: "bash",
  description:
    "Cross-platform shell tool (Windows/Linux). Runs in a sandboxed working directory. " +
    "Auto-fixes common interactive commands. Use for npm, git, builds. " +
    "Destructive or interactive commands are blocked.",
  schema: z.object({
    command: z.string().min(1).max(2000).describe("Shell command to execute"),
    timeout: z.number().min(5).max(120).optional().describe("Timeout in seconds (default: 20)"),
  }),
}
);


// Test
// Test
async function main(){
  const res = await bashTool.invoke({ command: "git clone https://github.com/Bienfait-ijambo/human-in-loop.git" ,timeout:60});
  console.log("res:", res);
}
main()
