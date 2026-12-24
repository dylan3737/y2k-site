// The reaper working on himself. He hands the request to a coding agent in a
// Terminal window the user watches:
//
//   local  : OpenCode, on Qwen3-Coder run by his own engine (llama-server).
//            Free, on this computer; fine for small and medium changes.
//   claude : Claude Code, for big jobs: Haiku 5.5 by default, or Sonnet or
//            Opus (the tray's Mind > Working on himself, or named in the request).
//
// The work happens in a fresh git worktree on its own branch, started from
// the commit the running app was built from, so the user's own checkout is
// never touched. When the agent is done the script runs the checks, offers to
// hand failures back to the agent, commits, and asks before rebuilding and
// reinstalling him. Nothing is pushed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

// The local coding model: Qwen3-Coder 30B (3 billion active at a time, so it
// is quick), at a size that leaves room in 24 GB for its working memory.
export const CODER = {
  name: 'Qwen3-Coder 30B',
  file: 'Qwen3-Coder-30B-A3B-Instruct-UD-Q3_K_XL.gguf',
  bytes: 13806312608,
  url: 'https://huggingface.co/unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF/resolve/main/Qwen3-Coder-30B-A3B-Instruct-UD-Q3_K_XL.gguf',
  // Room for two of his long files at once: with half this, it read them whole,
  // ran out, summed up, forgot and read them again (a 27-minute loop). Tried
  // on 24 GB: a 39,000-token prompt at about 150 tokens a second, no shortage.
  context: 65536,
  // Tried on a 24 GB M4 Pro: with every layer on the graphics card its working
  // memory ran out on the first long prompt. Keeping the experts of 12 of its
  // 48 layers on the processor fits, at about 250 tokens a second reading and
  // 25 writing. Smaller batches keep the working buffers small too.
  flags: '-ngl 99 --n-cpu-moe 12 -b 1024 -ub 512 -fa on --cache-type-k q8_0 --cache-type-v q8_0'
};
export const ENGINES = ['local', 'claude'];
// The Claude Code models a big job can use, by Claude Code's own names for them.
export const CLAUDE_MODELS = { haiku: 'Claude Haiku 5.5', sonnet: 'Claude Sonnet 5.5', opus: 'Claude Opus 5.5' };
export const pickClaudeModel = (m) => (Object.hasOwn(CLAUDE_MODELS, m) ? m : 'haiku');

// What the agent is told, around the user's request.
//
// The files are long (500 to 1000 lines each) and the local model's memory is
// small: reading two of them whole fills it, it forgets what it read, reads
// them again, and in the end believes it has finished. So it is told to find
// things first and read only what it needs, and given a map to find them by
// (names to search for, which do not go stale as line numbers do).
export function brief(request) {
  return [
    'You are improving the Reaper, a desktop companion app: a small hooded grim reaper who lives on the screen.',
    'The app is in desktop/ (Electron).',
    '',
    'The user asked for this:',
    request,
    '',
    'HOW TO READ THIS CODE. Its files are long (500 to 1000 lines) and your memory is short: if you read whole files you',
    'will run out of room and forget what you read. So:',
    '- Find things first: grep -n "name" desktop/renderer/*.js (or the bash tool with grep/rg).',
    '- Then read only around what you found: the read tool with offset and limit, 150 lines at most at a time.',
    '- Never read a whole file of more than 200 lines, desktop/README.md included: grep it for the part you need.',
    '- Make the edit as soon as you know enough. Do not re-read what you have already read.',
    '',
    'WHERE THINGS ARE (search for these names):',
    '- The soul meter (the bar by his feet): <div class="soul"> in desktop/renderer/index.html, drawn by paintSoul in desktop/renderer/app.js (#soulFill), styled by .soul in style.css.',
    '  The soul amount behind it (soul.get, soul.gain, soul.spend) is spent by the abilities: keep it.',
    '- The ring of abilities (the menu that opens on a click): desktop/renderer/app.js, function openRing, closeRing.',
    '- Every ability (name, cost, what it does): desktop/renderer/abilities.js, `const list = [`; Speak casts them by id (CASTABLE).',
    '- The page styles: desktop/renderer/style.css (search for the class name, e.g. .ring-btn).',
    '- The Garden idle game: rules in desktop/crypt.js (export function act), drawn by desktop/renderer/crypt.js.',
    '- The dragon: rules in desktop/dragon.js, drawn by desktop/renderer/dragon.js (createDragon).',
    '- Speak, his chat: desktop/oracle.js (the TOOLS list, the system prompt), desktop/renderer/speak.js.',
    '- The main process (windows, tray, saving): desktop/main.js. Sprites: desktop/assets/.',
    '- How the reaper himself looks and moves (drawn on a canvas, no sprites): desktop/renderer/look.js (poseAt, reaping, ROBES, BLADES).',
    '- Tests of the page: tests/desktop.mjs (search for the feature name, e.g. "ring").',
    '',
    'FIRST, check whether what was asked for is already there (grep for it). If it is, change nothing: say what is already there and stop.',
    '',
    'REMOVING something: take away only what the user sees (its markup, the lines that draw it, its styles). Keep the logic other code uses.',
    'Before you delete a function or variable, grep for its name: if anything else uses it, keep it, and take out only the drawing.',
    'To stop something being drawn, delete or guard only the line that touches it, never the function around it: a function that draws often does other things too (saving, locking, counting).',
    'Do not announce the next step and stop: call the edit tool. You are not finished until git diff --stat shows your change.',
    'Make the change with small, careful edits in the style of the code around them.',
    'FIX THE APP, NOT THE TEST. When the checks fail, the cause is almost always in the code you changed: read the error, find the line it names, fix that.',
    'Edit a test only when the thing it checks was deliberately taken away. Never edit one just to make it pass, and never leave a file that does not parse.',
    'Do not touch .github/ or anything outside this folder. Do not push.',
    'Do not run the test suites yourself (they take a long time): when you finish, the checks are run for you, and any failures handed back.',
    'Before you say you are done, run git diff --stat: if it shows nothing, you have not made the change yet.'
  ].join('\n');
}

// A branch name from the request: "Make the ghosts slower!" -> make-the-ghosts-slower.
export function slug(request) {
  return String(request).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') || 'work';
}

export const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";


// The shell that gets the coding agent ready: for the free engine, OpenCode and
// his own engine (downloading the model if it is missing); for Claude, Claude
// Code. It leaves an agent() function for the rest of the script to call, which
// works in $WORK. Shared by the job on himself and the job on a project.
export function engineSetup({ local, claudeModel, model, server, port, configFile }) {
  return local ? `
command -v opencode >/dev/null || {
  say "OpenCode, the coding agent for his own engine, is not installed."
  ask "Install it now with npm (npm install -g --allow-scripts=opencode-ai opencode-ai)?" && npm install -g --allow-scripts=opencode-ai opencode-ai || fail "Without OpenCode, try again with Claude."
}
MODEL=${q(model)}
if [ ! -f "$MODEL" ]; then
  say "His coding mind, ${CODER.name}, is not here yet: a one-time download of 13.8 GB."
  ask "Download it now?" || fail "Not downloaded."
  curl -L --fail -C - --progress-bar -o "$MODEL.part" ${q(CODER.url)} || fail "The download stopped. Run this again to carry on from there."
  [ "$(stat -f%z "$MODEL.part")" = ${q(String(CODER.bytes))} ] && mv "$MODEL.part" "$MODEL" || fail "The download is not whole. Run this again to carry on."
fi
step waking "Loading his coding mind (about a minute)."
say "Waking his coding mind (this takes a minute)…"
# It needs nearly all the memory: any small free mind left running is put to
# sleep first (the app wakes it again when it is next asked something).
pkill -f "Reaper/models/Qwen3-4B" 2>/dev/null; sleep 1
SERVER=${q(server)}
DYLD_LIBRARY_PATH="$(dirname "$SERVER")" "$SERVER" -m "$MODEL" --host 127.0.0.1 --port ${q(String(port))} --jinja \\
  -c ${CODER.context} -np 1 ${CODER.flags} --no-webui > "$LOGS/server.log" 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null; case "$STEP" in done|kept|nothing|failed|reinstalled) ;; *) STEP=stopped; status stopped "The Terminal window was closed, or the job was cancelled." ;; esac' EXIT
for i in $(seq 1 300); do
  curl -sf http://127.0.0.1:${port}/health >/dev/null && break
  kill -0 $SERVER_PID 2>/dev/null || fail "His coding mind would not wake. The log is in $LOGS/server.log"
  sleep 1
done
export OPENCODE_CONFIG=${q(configFile)}
# Run, not the interactive view: it works on its own and ends when it is done,
# so the job goes on to the checks without anyone having to quit it.
agent() { (cd "$WORK" && opencode run -m reaper/qwen3-coder "$1"); }
` : `
command -v claude >/dev/null || fail "Claude Code is not installed: see https://claude.com/claude-code"
# Signed in with a Claude plan, Claude Code uses it: no charge by the token.
# An API key in the environment would be billed instead, so it is set aside.
if grep -q '"oauthAccount"' "$HOME/.claude.json" 2>/dev/null; then unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN; fi
# The model chosen in the tray (Mind > Working on himself), or for this job. /model in Claude Code changes it mid-job.
agent() { claude --model ${claudeModel} "$1"; }
`;
}

// The shell that runs the agent on the request in $PROMPT_FILE: a watch against
// a free engine getting lost, then nudges if it stops having changed nothing.
// Shared by the job on himself and the job on a project.
export function agentRun({ local, claudeModel }) {
  return `say "Handing over to ${local ? 'OpenCode on ' + CODER.name + '. It works on its own and finishes by itself.' : 'Claude Code on ' + CLAUDE_MODELS[claudeModel] + '. Quit it when the work is done.'}"
step coding "The coding agent is making the change."
${local ? `# If his coding mind gets lost (nothing changed in STALL_MIN minutes), it is
# stopped rather than left to go round in circles.
STALL_MIN=20
snap() { git -C "$WORK" status --porcelain; git -C "$WORK" diff | cksum; }
SNAP0="$(snap)"
( t=0; while sleep 60; do
    t=$((t + 1))
    [ "$(snap)" != "$SNAP0" ] && exit 0
    if [ $t -ge $STALL_MIN ]; then touch "$LOGS/stalled"; pkill -f "opencode run -m reaper/qwen3-coder"; exit 0; fi
  done ) &
WATCH=$!
` : ''}agent "$(cat "$PROMPT_FILE")"
${local ? `# A small model often says what it will do and stops. Nudge the same session
# twice to make the edit before calling the job empty.
for nudge in 1 2; do
  [ -f "$LOGS/stalled" ] && break
  [ -n "$(git status --porcelain)" ] && break
  say "It stopped without changing anything. Nudging it (try $nudge of 2)…"
  step coding "It stopped without making the change; nudging it (try $nudge of 2)."
  (cd "$WORK" && opencode run -c -m reaper/qwen3-coder "You have not changed any file yet: git diff --stat is empty. Do not describe what you will do: call the edit tool now. Make the smallest change that does what was asked, then run git diff --stat.")
done
kill $WATCH 2>/dev/null
[ -f "$LOGS/stalled" ] && say "His coding mind got lost: nothing changed in $STALL_MIN minutes, so it was stopped."
` : ''}`;
}

// The script the Terminal runs. Every value from outside is single-quoted,
// and the request itself is read from a file, never spliced into the script.
export function script(o) {
  const { engine, repo, base, branch, work, promptFile, server, model, configFile, appPath, port } = o;
  const resume = !!o.resume;
  const claudeModel = pickClaudeModel(o.claudeModel);
  const local = engine === 'local';
  return `#!/bin/bash
# The reaper works on himself. Written by the app; safe to delete.
set -u
REPO=${q(repo)}
BASE=${q(base)}
BRANCH=${q(branch)}
WORK=${q(work)}
PROMPT_FILE=${q(promptFile)}
APP=${q(appPath)}
LOGS="$WORK.logs"
STATUS=${q(o.statusFile || '')}
STARTED=$(date +%s)
# What step it is on, for the app (Speak asks "how is the job going?").
status() {
  [ -n "$STATUS" ] || return 0
  printf 'step=%s\\nstarted=%s\\nat=%s\\npid=%s\\nbranch=%s\\nwork=%s\\nbase=%s\\ndetail=%s\\n' "$1" "$STARTED" "$(date +%s)" "$$" "$BRANCH" "$WORK" "$BASE" "$(printf '%s' "\${2:-}" | tr '\\n' ' ')" > "$STATUS.tmp" && mv "$STATUS.tmp" "$STATUS"
}
STEP=start
trap 'case "$STEP" in done|kept|nothing|failed|reinstalled) ;; *) STEP=stopped; status stopped "The Terminal window was closed, or the job was cancelled." ;; esac' EXIT
step() { STEP="$1"; status "$@"; }
say() { printf '\\n\\033[35m☠ %s\\033[0m\\n' "$*"; }
ask() { local a; read -r -p "$1 [y/N] " a; [[ "$a" =~ ^[Yy] ]]; }
fail() { STEP=failed; status failed "$*"; say "$*"; echo; read -r -p "Press Return to close." _; exit 1; }

say "The reaper works on himself:"
cat "$PROMPT_FILE" | sed -n '/^The user asked for this:$/,/^$/p' | sed '1d;$d'
say "On branch $BRANCH, in $WORK. Your own checkout is left alone."

${resume ? `step copying "Going back to his copy, with the changes so far."
cd "$WORK" 2>/dev/null || fail "His copy is gone: $WORK"
mkdir -p "$LOGS"; rm -f "$LOGS/stalled"
say "Carrying on where it stopped. The changes so far are still there."
if [ ! -d node_modules ] || [ ! -d desktop/node_modules ]; then
  step installing "Fetching what he is built with (npm)."
  npm ci --silent --no-audit --no-fund && (cd desktop && npm ci --silent --no-audit --no-fund) || fail "npm could not install his parts."
fi
` : `step copying "Making a fresh copy of his code."
cd "$REPO" || fail "His source folder is gone: $REPO"
git cat-file -e "$BASE^{commit}" 2>/dev/null || fail "The commit he was built from ($BASE) is not in $REPO."
mkdir -p "$(dirname "$WORK")"
git worktree add -q -b "$BRANCH" "$WORK" "$BASE" || fail "Could not make a fresh copy of his code."
cd "$WORK" || exit 1
mkdir -p "$LOGS"

step installing "Fetching what he is built with (npm)."
say "Fetching what he is built with (npm)…"
npm ci --silent --no-audit --no-fund && (cd desktop && npm ci --silent --no-audit --no-fund) || fail "npm could not install his parts."
`}${engineSetup({ local, claudeModel, model, server, port, configFile })}
${agentRun({ local, claudeModel })}
git add -A
${local ? `# The local model can believe it has finished when it has not. Check, and
# offer the job to Claude Code instead.
if git diff --cached --quiet && command -v claude >/dev/null; then
  say "OpenCode made no changes, whatever it said."
  if ask "Hand the job to Claude Code (${CLAUDE_MODELS[claudeModel]}) instead?"; then
    kill $SERVER_PID 2>/dev/null
    agent() { claude --model ${claudeModel} "$1"; }
    agent "$(cat "$PROMPT_FILE")"
    git add -A
  fi
fi
` : ''}if git diff --cached --quiet; then
  say "Nothing changed: the agent made no edits, whatever it said."
  STEP=nothing; status nothing "The agent changed nothing (it may have found it was there already). The copy was removed."
  cd "$REPO" && git worktree remove --force "$WORK" && git branch -q -D "$BRANCH"
  read -r -p "Press Return to close." _; exit 0
fi

for round in 1 2 3; do
  say "Checking his work: the quick checks first, then the page (about 15 minutes)…"
  step checks "Round $round: lint, does the page start, the quick checks, then the page tests (about 15 minutes)."
  # $LOGS/stage says how far the checks got, so a failure can be told apart.
  if (echo lint > "$LOGS/stage"; npm run lint --silent && echo boot > "$LOGS/stage" && node tests/boot.mjs && echo quick > "$LOGS/stage" && (cd desktop && npm run test:quick --silent) && echo page > "$LOGS/stage" && node tests/desktop.mjs) > "$LOGS/checks.log" 2>&1; then
    PASSED=1; break
  fi
  PASSED=0
  tail -n 25 "$LOGS/checks.log"
  [ $round = 3 ] && break
${local ? `${escalateBlock(claudeModel)}  if [ -n "$ESCALATED" ]; then
    step waiting "The checks failed (round $round). It is asking in the Terminal whether to hand them back to Claude Code."
    ask "The checks fail. Hand them back to Claude Code to fix?" || break
  else
    say "The checks failed (round $round). Handing them back to his coding mind: it costs nothing."
  fi
` : `  step waiting "The checks failed (round $round). It is asking in the Terminal whether to hand them back to the agent."
  ask "The checks fail. Hand them back to the agent to fix?" || break
`}  step coding "The agent is fixing what the checks found (round $round)."
  agent "The checks fail. Here is the end of their output; fix the cause, then run them again.
$(tail -n 40 "$LOGS/checks.log")"
  git add -A
done

git add -A
git -c user.name="$(git config user.name || echo Reaper)" -c user.email="$(git config user.email || echo reaper@localhost)" \\
  commit -q -m "Reaper works on himself: $(sed -n '/^The user asked for this:$/{n;p;}' "$PROMPT_FILE" | cut -c1-60)" || true
say "Committed on $BRANCH."

if [ "$PASSED" != 1 ]; then
  STEP=failed; status failed "The checks still fail, so he was not reinstalled. The work is kept on $BRANCH."
  fail "The checks still fail, so he was not reinstalled. The work is kept on $BRANCH, in $WORK."
fi
say "The checks pass. What changed:"
git show --stat --format= HEAD | sed 's/^/  /'
${local ? `# In plain words, from his coding mind (still awake, and free): what the change does.
git show --format= HEAD | head -c 12000 > "$LOGS/change.diff"
node -e 'const fs = require("fs"); const d = fs.readFileSync(process.argv[1], "utf8");
fetch("http://127.0.0.1:${port}/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ temperature: 0.2, max_tokens: 120, messages: [{ role: "user", content: "In two short, plain sentences for someone who does not program, say what this change does to the app (what they will see). No code, no file names.\\n\\n" + d }] }) })
  .then((r) => r.json()).then((j) => { const t = String(j.choices[0].message.content || "").trim(); fs.writeFileSync(process.argv[2], t); if (t) console.log("\\n  In short: " + t); }).catch(() => {});' "$LOGS/change.diff" "$LOGS/summary.txt"
` : ''}
step waiting "The checks pass. It is asking in the Terminal whether to rebuild and reinstall him. $(cat "$LOGS/summary.txt" 2>/dev/null)"
if ask "Rebuild and reinstall him now?"; then
  step building "Rebuilding him with the change." 
  mkdir -p desktop/vendor/llama/darwin-arm64 && cp -R "$APP/Contents/Resources/llama/." desktop/vendor/llama/darwin-arm64/
  (cd desktop && node tools/build-info.mjs && CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac dir --arm64 >/dev/null) || fail "The build failed; he was not reinstalled."
  NEW="$(ls -d desktop/dist/mac-arm64/*.app | head -1)"
  osascript -e 'quit app "Reaper"' 2>/dev/null; sleep 2
  BEFORE="$HOME/.Trash/Reaper-before-$(basename "$BRANCH")-$(date +%s).app"
  mv "$APP" "$BEFORE" && ditto "$NEW" "$APP" || fail "Could not put the new one in place."
  STEP=reinstalled; status reinstalled "$BEFORE"
  open "$APP"
  say "Reinstalled. The one before is in the Trash, if you want him back as he was (or ask him to undo it)."
else
  STEP=kept; status kept "The checks passed; not reinstalled. The work is kept on $BRANCH."
fi
say "To keep this for good, merge $BRANCH. To drop it: git worktree remove '$WORK' && git branch -D $BRANCH"
read -r -p "Press Return to close." _
`;
}

// Noticed early: his coding mind broke the page (lint or the page-start check
// failed) and either took out far more than it put in, or failed it a second
// time. Rather than go round again, offer the job to Claude Code, and only if
// the user says yes. Local engine only: Claude is already the best on offer.
export const escalateBlock = (claudeModel, fast = ['lint', 'boot'], what = 'the page') => `  if [ -z "$ESCALATED" ] && command -v claude >/dev/null; then
    STAGE="$(cat "$LOGS/stage" 2>/dev/null)"
    read -r ADDED DELETED <<< "$(git diff --cached --numstat | awk '{a += $1; d += $2} END {print a + 0, d + 0}')"
    if { ${fast.map((name) => `[ "$STAGE" = ${name} ]`).join(' || ')}; } && { [ "$round" -ge 2 ] || { [ "$DELETED" -ge 15 ] && [ "$DELETED" -gt $((ADDED * 2)) ]; }; }; then
      step waiting "His coding mind broke ${what} (it took out $DELETED lines and put in $ADDED). It is asking in the Terminal whether to hand the job to Claude Code."
      say "His coding mind broke ${what}: it took out $DELETED lines and put in $ADDED, and the $STAGE check fails. Another go with the same mind is unlikely to do better."
      if ask "Hand the job to Claude Code (${CLAUDE_MODELS[claudeModel]}) instead?"; then
        kill $SERVER_PID 2>/dev/null
        agent() { claude --model ${claudeModel} "$1"; }
        ESCALATED=1
        step coding "Claude Code is putting right what the first try broke."
        agent "A smaller coding model started this change and it broke ${what}: the checks below fail. Look at git diff. Undo what is wrong (never delete a function that other code still uses), then make the change properly.

$(cat "$PROMPT_FILE")

The checks fail:
$(tail -n 40 "$LOGS/checks.log")"
        git add -A
        continue
      fi
    fi
  fi
`;

// Tools his coding mind never needs for a change to his own code. Each one is
// described to the model on every request: switched off, the first prompt is
// about 4,500 tokens instead of 10,900, which is about 20 seconds less before it
// starts (measured on the M4 Pro, from a cold engine).
export const UNUSED_TOOLS = ['webfetch', 'websearch', 'todowrite', 'todoread', 'task', 'patch', 'skill', 'question'];

// OpenCode's settings: one provider, his own engine.
export function opencodeConfig(port) {
  return {
    $schema: 'https://opencode.ai/config.json',
    provider: {
      reaper: {
        npm: '@ai-sdk/openai-compatible',
        name: "The reaper's engine",
        options: { baseURL: 'http://127.0.0.1:' + port + '/v1' },
        models: { 'qwen3-coder': { name: CODER.name, limit: { context: CODER.context, output: 8192 } } }
      }
    },
    model: 'reaper/qwen3-coder',
    tools: Object.fromEntries(UNUSED_TOOLS.map((t) => [t, false])),
    autoupdate: false,
    share: 'disabled'
  };
}

// Where he was built from: the commit, and the repository that holds it.
export function readBuildInfo(file) {
  try {
    const info = JSON.parse(fs.readFileSync(file, 'utf8'));
    return info && info.commit && info.repo ? info : null;
  } catch {
    return null;
  }
}

// Added to the brief when a stopped job is carried on.
const RESUME_NOTE = [
  'THIS JOB WAS STOPPED PART-WAY AND IS BEING CARRIED ON. Some of the change may already be made, in this folder, not yet committed.',
  'Run git diff first (git diff --stat, then read the parts that matter) to see what is done. Do not redo it and do not undo it:',
  'finish what is missing, then stop.'
].join('\n');

// Write the script and its files, and open it in Terminal.
export async function start({ request, engine = 'claude', claudeModel = 'haiku', info, dataDir, server, appPath, port = 8791, open = openInTerminal, now = Date.now(), workRoot = path.join(os.homedir(), 'ReaperWork'), resume = null }) {
  const text = String(request || '').trim().slice(0, 2000);
  if (!text) return { ok: false, error: 'request must say what to change' };
  if (!ENGINES.includes(engine)) return { ok: false, error: 'engine must be local or claude' };
  if (process.platform !== 'darwin' && open === openInTerminal) return { ok: false, error: 'Working on himself works on macOS for now.' };
  if (!info) return { ok: false, error: "I don't know where my source is: this copy of me was built without it. Build me from my repository (npm run dist:mac)." };
  if (!fs.existsSync(path.join(info.repo, '.git'))) return { ok: false, error: 'My source folder is not there any more: ' + info.repo };
  if (engine === 'local' && (!server || !fs.existsSync(server))) return { ok: false, error: 'My engine is missing from this install.' };

  const stamp = new Date(now).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const branch = resume ? resume.branch : 'reaper/' + slug(text) + '-' + stamp;
  const dir = path.join(dataDir, 'self-work');
  fs.mkdirSync(dir, { recursive: true });
  const work = resume ? resume.work : path.join(workRoot, branch.replace('/', '-'));
  const base = resume ? resume.base : info.commit;
  const promptFile = path.join(dir, stamp + '.prompt.txt');
  const configFile = path.join(dir, 'opencode.json');
  const scriptFile = path.join(dir, stamp + '.command');
  const statusFile = path.join(dir, stamp + '.status');
  fs.writeFileSync(promptFile, brief(text) + (resume ? '\n' + RESUME_NOTE + '\n' : '\n'));
  fs.writeFileSync(statusFile, 'step=opening\nstarted=' + Math.floor(now / 1000) + '\nat=' + Math.floor(now / 1000) + '\nbranch=' + branch + '\nwork=' + work + '\nbase=' + base + '\ndetail=Opening the Terminal.\n');
  fs.writeFileSync(configFile, JSON.stringify(opencodeConfig(port), null, 2));
  fs.writeFileSync(scriptFile, script({
    engine, claudeModel, repo: info.repo, base, branch, work, promptFile, resume: !!resume, configFile, appPath, port, statusFile,
    server, model: path.join(dataDir, 'models', CODER.file)
  }), { mode: 0o755 });
  const opened = await open(scriptFile);
  return opened.ok
    ? { ok: true, result: { opened: 'Terminal', engine: engine === 'local' ? 'OpenCode on ' + CODER.name : 'Claude Code on ' + CLAUDE_MODELS[pickClaudeModel(claudeModel)], branch, folder: work,
      status: 'Started, not done: the work happens in the Terminal window now. Nothing has changed yet; the user watches it, it is checked, and they are offered a reinstall at the end.' } }
    : opened;
}

// --- The job, from the app: how it is going, cancelling it, undoing it ------------------

// Carry on the newest job if it stopped part-way: the same copy and branch, with
// the changes so far, in a new Terminal window.
export async function resumeJob(dataDir, options) {
  const file = latestJob(dataDir);
  const s = file && readStatus(file);
  if (!s) return { ok: false, error: 'There is no job to carry on.' };
  const stopped = s.step === 'stopped' || (!FINISHED.includes(s.step) && s.pid && !alive(Number(s.pid)));
  if (!stopped) {
    return { ok: false, error: FINISHED.includes(s.step) ? 'That job is not stopped part-way (' + (STEPS[s.step] || s.step) + '), so there is nothing to carry on.' : 'That job is still running.' };
  }
  if (!s.work || !fs.existsSync(path.join(s.work, '.git'))) return { ok: false, error: 'Its copy is gone, so it cannot be carried on. It would have to start again.' };
  const request = (() => { try { return fs.readFileSync(file.replace(/\.status$/, '.prompt.txt'), 'utf8').split('The user asked for this:\n')[1].split('\n\n')[0]; } catch { return null; } })();
  if (!request) return { ok: false, error: 'Its request was lost, so it cannot be carried on.' };
  const out = await start({ ...options, dataDir, request, resume: { branch: s.branch, work: s.work, base: s.base } });
  if (out.ok) out.result.status = 'Carrying on in a new Terminal window, from the changes so far. Not done yet: the user watches it, it is checked, and they are offered a reinstall at the end.';
  return out;
}

// What each step means, for Speak.
export const STEPS = {
  opening: 'opening the Terminal', copying: 'making a fresh copy of his code', installing: 'fetching what he is built with (npm)',
  waking: 'loading his coding mind', coding: 'the coding agent is making the change', checks: 'checking the work',
  waiting: 'waiting for you in the Terminal', building: 'rebuilding him', reinstalled: 'done, and reinstalled',
  kept: 'done: the checks passed, not reinstalled', failed: 'stopped: it failed', nothing: 'done: nothing was changed',
  stopped: 'stopped: the Terminal was closed or the job cancelled', cancelled: 'cancelled'
};
const FINISHED = ['reinstalled', 'kept', 'failed', 'nothing', 'stopped', 'cancelled'];

export function readStatus(file) {
  try {
    const out = {};
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const i = line.indexOf('=');
      if (i > 0) out[line.slice(0, i)] = line.slice(i + 1);
    }
    return out.step ? out : null;
  } catch {
    return null;
  }
}

// The newest job's status file, or null.
export function latestJob(dataDir) {
  const dir = path.join(dataDir, 'self-work');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.status')); } catch { return null; }
  if (!files.length) return null;
  files.sort();
  return path.join(dir, files[files.length - 1]);
}

// Is the job on himself running now?
export function isRunning(dataDir) {
  const file = latestJob(dataDir);
  const s = file && readStatus(file);
  return !!s && !FINISHED.includes(s.step) && !!s.pid && !!alive(Number(s.pid));
}

export const alive = (pid) => { try { return pid > 0 && process.kill(pid, 0); } catch { return false; } };
const run = (cmd, args, opts = {}) => new Promise((resolve) => execFile(cmd, args, { timeout: 20000, ...opts }, (err, stdout) => resolve(err ? null : String(stdout))));

// How the newest job is going: its step, how long it has run, what it has changed.
export async function jobStatus(dataDir, now = Date.now()) {
  const file = latestJob(dataDir);
  const s = file && readStatus(file);
  if (!s) return { ok: true, result: { job: 'none: he has not worked on himself yet' } };
  let step = s.step;
  // A job whose script is gone without saying so was closed.
  if (!FINISHED.includes(step) && s.pid && !alive(Number(s.pid))) step = 'stopped';
  const request = (() => { try { return fs.readFileSync(file.replace(/\.status$/, '.prompt.txt'), 'utf8').split('The user asked for this:\n')[1].split('\n')[0]; } catch { return null; } })();
  const minutes = Math.max(0, Math.round((Math.floor(now / 1000) - Number(s.started || 0)) / 60));
  const short = request ? (request.split(/(?<=[.;!?])\s/)[0].replace(/[.;]$/, '').slice(0, 100) + (request.length > 100 ? '…' : '')) : null;
  const out = { request: short, step: STEPS[step] || step, finished: FINISHED.includes(step), minutes, branch: s.branch };
  if (s.detail && step !== 'reinstalled') out.detail = s.detail;
  if (s.work && fs.existsSync(s.work)) {
    const changed = await run('git', ['-C', s.work, 'diff', '--stat', s.base || 'HEAD']);
    out.changed = changed ? changed.trim().split('\n').map((l) => l.trim()).slice(-8) : [];
    if (!out.changed.length) out.changed = 'nothing yet';
    // A job that stopped part-way leaves its work in its copy. Say so, so it is not thrown away unknowingly.
    if ((step === 'stopped' || step === 'failed') && Array.isArray(out.changed)) {
      out.kept = step === 'stopped'
        ? 'The changes so far are still in ' + s.work + ' on branch ' + s.branch + ', unchecked and not installed. He can carry it on (resume), or cancelling would throw them away.'
        : 'The changes are still in ' + s.work + ' on branch ' + s.branch + '. The checks were run and still fail, so he was not reinstalled. It cannot be carried on; cancelling would throw the changes away.';
    }
  }
  try { out.summary = fs.readFileSync(path.join(s.work + '.logs', 'summary.txt'), 'utf8').trim() || undefined; } catch { /* none */ }
  if (step === 'reinstalled') out.canUndo = 'yes: the one before is in the Trash';
  return { ok: true, result: out };
}

// Every process under a pid (children first), then the pid.
export async function tree(pid) {
  const ps = await run('ps', ['-axo', 'pid=,ppid=']);
  if (!ps) return [pid];
  const kids = new Map();
  for (const line of ps.trim().split('\n')) {
    const [p, pp] = line.trim().split(/\s+/).map(Number);
    if (!kids.has(pp)) kids.set(pp, []);
    kids.get(pp).push(p);
  }
  const out = [];
  const walk = (p) => { for (const k of kids.get(p) || []) walk(k); out.push(p); };
  walk(pid);
  return out;
}

// Remove a job's copy, its branch and its logs (the user's own checkout is not touched).
async function clearAway(s, repo) {
  if (s.work && fs.existsSync(s.work)) await run('git', ['-C', repo, 'worktree', 'remove', '--force', s.work]);
  await run('git', ['-C', repo, 'worktree', 'prune']);
  if (s.branch) await run('git', ['-C', repo, 'branch', '-D', s.branch]);
  if (s.work) fs.rmSync(s.work + '.logs', { recursive: true, force: true });
}

// Cancel the newest job: stop it (agent, engine, checks), and throw its work away.
export async function cancelJob(dataDir, repo) {
  const file = latestJob(dataDir);
  const s = file && readStatus(file);
  if (!s) return { ok: false, error: 'There is no job to cancel.' };
  if (s.step === 'reinstalled') return { ok: false, error: 'That job is done and he was reinstalled with it: undo it instead.' };
  if (s.step === 'cancelled') return { ok: false, error: 'That job was cancelled already.' };
  const pid = Number(s.pid);
  if (alive(pid)) {
    for (const p of await tree(pid)) { try { process.kill(p, 'SIGTERM'); } catch { /* gone */ } }
  }
  await new Promise((r) => setTimeout(r, 800));
  await clearAway(s, repo);
  fs.writeFileSync(file, Object.entries({ ...s, step: 'cancelled', detail: 'Cancelled from the app; its copy and branch are gone.' }).map(([k, v]) => k + '=' + v).join('\n') + '\n');
  return { ok: true, result: { cancelled: s.branch, note: 'Stopped, and its copy and branch removed. Nothing of it was installed. The Terminal window can be closed.' } };
}

// Undo a job he was reinstalled with: the one before comes back from the Trash.
// He is the app being replaced, so a small script does it after he quits.
export async function undoJob(dataDir, repo, appPath, { quit, spawnDetached } = {}) {
  const file = latestJob(dataDir);
  const s = file && readStatus(file);
  if (!s) return { ok: false, error: 'There is nothing to undo.' };
  if (s.step !== 'reinstalled') {
    return FINISHED.includes(s.step) || !alive(Number(s.pid))
      ? { ok: false, error: 'The last job was not installed, so there is nothing to undo.' }
      : { ok: false, error: 'The job is still running: cancel it instead.' };
  }
  const before = s.detail;
  if (!before || !fs.existsSync(before)) return { ok: false, error: 'The one before is not in the Trash any more, so he cannot go back.' };
  await clearAway(s, repo);
  fs.writeFileSync(file, Object.entries({ ...s, step: 'cancelled', detail: 'Undone: the one before was put back.' }).map(([k, v]) => k + '=' + v).join('\n') + '\n');
  const q2 = (x) => "'" + String(x).replace(/'/g, "'\\''") + "'";
  const sh = 'sleep 2; mv ' + q2(appPath) + ' "$HOME/.Trash/Reaper-undone-$(date +%s).app" && mv ' + q2(before) + ' ' + q2(appPath) + ' && open ' + q2(appPath);
  spawnDetached(sh);
  setTimeout(quit, 1500);
  return { ok: true, result: { undone: s.branch, note: 'He goes back to how he was: he closes, and the one before opens in a moment.' } };
}

export function openInTerminal(file) {
  return new Promise((resolve) => {
    execFile('open', ['-a', 'Terminal', file], (err) => resolve(err ? { ok: false, error: 'Terminal would not open: ' + err.message } : { ok: true }));
  });
}
