#!/usr/bin/env node
// wp2next check-noindex: print the HTTP status and X-Robots-Tag header of one or more URLs.
//
// Used at the phase 11 checkpoint to confirm a protected Vercel preview serves /brand/ and
// /components/ with `X-Robots-Tag: noindex, nofollow`. A script instead of a `node -e` one-liner so
// the command line carries no quotes, `||` or `&` that a shell (PowerShell, cmd.exe behind an npm
// .cmd shim, bash) would re-parse.
//
// Usage (under the secret store, so the bypass secret is only in the process environment):
//   secrets.py run -- node check-noindex.mjs https://<preview host>/brand/ [more URLs]
//   node check-noindex.mjs --selftest
//
// When VERCEL_AUTOMATION_BYPASS_SECRET is set it is sent as x-vercel-protection-bypass to each URL's
// own host only (no redirects are followed, so it never reaches another host). The value is never
// printed. Output: one line per URL, `<status> <x-robots-tag or "-"> <url>`.
// Exit codes: 0 = every URL answered; 1 = bad arguments or a request failed.

const HEADER = 'x-vercel-protection-bypass';

export function buildHeaders(env) {
  const secret = (env && env.VERCEL_AUTOMATION_BYPASS_SECRET) || '';
  return secret ? { [HEADER]: secret } : {};
}

export function formatLine(status, robots, url) {
  return `${status} ${robots || '-'} ${url}`;
}

async function check(url) {
  const res = await fetch(url, { headers: buildHeaders(process.env), redirect: 'manual' });
  return formatLine(res.status, res.headers.get('x-robots-tag'), url);
}

function selftest() {
  const assert = (cond, msg) => {
    if (!cond) throw new Error('selftest failed: ' + msg);
  };
  assert(Object.keys(buildHeaders({})).length === 0, 'no secret, no header');
  assert(buildHeaders({ VERCEL_AUTOMATION_BYPASS_SECRET: 'x' })[HEADER] === 'x', 'secret sent as header');
  assert(formatLine(200, 'noindex, nofollow', 'https://a/') === '200 noindex, nofollow https://a/', 'format');
  assert(formatLine(404, null, 'https://a/') === '404 - https://a/', 'format without header');
  console.log('check-noindex.mjs: selftest ok');
}

async function main(argv) {
  if (argv.includes('--selftest')) {
    selftest();
    return 0;
  }
  const urls = argv.filter((a) => !a.startsWith('--'));
  if (!urls.length || argv.includes('--help')) {
    console.error('usage: node check-noindex.mjs <url> [url...]  (run under secrets.py run --)');
    return 1;
  }
  let code = 0;
  for (const url of urls) {
    try {
      new URL(url);
      console.log(await check(url));
    } catch (err) {
      console.error(`check-noindex.mjs: ${url}: ${err && err.message ? err.message : err}`);
      code = 1;
    }
  }
  return code;
}

main(process.argv.slice(2)).then((code) => process.exit(code));
