/**
 * Builds the Android app from client/dist with the tools of the Android SDK, without Gradle and without
 * libraries. Needs ANDROID_HOME (build-tools, a platform from API 35), a JDK and zip.
 *   node android/build.mjs          release/Spidi-Ski-<version>.apk, signed with the permanent key:
 *                                   ANDROID_KEYSTORE (file, PKCS12), ANDROID_KEYSTORE_PASSWORD
 *   node android/build.mjs --test   release/Spidi-Ski-<version>-test.apk: throwaway key, DevTools allowed
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const MIN_SDK = 24, TARGET_SDK = 35;
const KEY_ALIAS = 'spidi-ski';

const here = import.meta.dirname;
const test = process.argv.includes('--test');
const { version } = JSON.parse(readFileSync(join(here, '../package.json'), 'utf8'));
const [major, minor, patch] = version.split('.').map(Number);
if (minor > 99 || patch > 99) throw new Error('versionCode: Minor und Patch dürfen höchstens 99 sein');
const versionCode = major * 10000 + minor * 100 + patch;

const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
if (!sdk) throw new Error('ANDROID_HOME fehlt');
const game = join(here, '../client/dist');
if (!existsSync(join(game, 'index.html'))) throw new Error('client/dist fehlt: zuerst "npm run build -w client"');

const newest = (dir, pattern) => {
  const list = readdirSync(join(sdk, dir)).filter((d) => pattern.test(d)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!list.length) throw new Error(`Nichts Passendes in ${dir} des Android-SDK`);
  return join(sdk, dir, list.at(-1));
};
const tools = newest('build-tools', /^\d+\.\d+\.\d+$/);
const platform = join(newest('platforms', /^android-(3[5-9]|[4-9]\d)(\.\d+)?$/), 'android.jar');
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } });
const tool = (name) => join(tools, name);
console.log(`Version ${version} (${versionCode}), ${tools}, ${platform}`);

const build = join(here, 'build'), release = join(here, 'release');
rmSync(build, { recursive: true, force: true });
for (const d of ['assets', 'gen', 'classes', 'dex']) mkdirSync(join(build, d), { recursive: true });
mkdirSync(release, { recursive: true });
cpSync(game, join(build, 'assets/game'), { recursive: true });

// resources, manifest and game
run(tool('aapt2'), ['compile', '--dir', join(here, 'res'), '-o', join(build, 'res.zip')]);
const raw = join(build, 'raw.apk');
run(tool('aapt2'), [
  'link', '-o', raw, '-I', platform, '--manifest', join(here, 'AndroidManifest.xml'), '-A', join(build, 'assets'), '--java', join(build, 'gen'),
  '--min-sdk-version', String(MIN_SDK), '--target-sdk-version', String(TARGET_SDK), '--version-code', String(versionCode), '--version-name', version,
  ...(test ? ['--debug-mode'] : []), join(build, 'res.zip'),
]);

// code
const files = (dir, ext) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));
run('javac', ['-encoding', 'UTF-8', '-source', '11', '-target', '11', '-Xlint:-options', '-classpath', platform, '-d', join(build, 'classes'), ...files(join(here, 'src'), '.java'), ...files(join(build, 'gen'), '.java')]);
run(tool('d8'), ['--release', '--min-api', String(MIN_SDK), '--lib', platform, '--output', join(build, 'dex'), ...files(join(build, 'classes'), '.class')]);
run('zip', ['-q', '-j', raw, join(build, 'dex/classes.dex')]);

// align and sign
let keystore = process.env.ANDROID_KEYSTORE, password = process.env.ANDROID_KEYSTORE_PASSWORD;
if (test) {
  keystore = join(build, 'test.keystore');
  password = 'nur-zum-testen';
  run('keytool', ['-genkeypair', '-keystore', keystore, '-storetype', 'PKCS12', '-storepass:env', 'KEY_PASS', '-alias', KEY_ALIAS, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '30', '-dname', 'CN=Spidi Ski Test'], { KEY_PASS: password });
} else if (!keystore || !password || !existsSync(keystore)) throw new Error('Signaturschlüssel fehlt: ANDROID_KEYSTORE und ANDROID_KEYSTORE_PASSWORD');
const aligned = join(build, 'aligned.apk');
const apk = join(release, `Spidi-Ski-${version}${test ? '-test' : ''}.apk`);
run(tool('zipalign'), ['-f', '4', raw, aligned]);
run(tool('apksigner'), ['sign', '--ks', keystore, '--ks-key-alias', KEY_ALIAS, '--ks-pass', 'env:KEY_PASS', '--v4-signing-enabled', 'false', '--out', apk, aligned], { KEY_PASS: password });
run(tool('apksigner'), ['verify', '--print-certs', apk]);
console.log(`Fertig: ${apk}`);
