#!/usr/bin/env node
/**
 * Zero-dependency Aliyun OSS publisher for Wisp releases & Tauri v2 updater manifests.
 *
 * Required environment variables:
 *   ALIYUN_OSS_ACCESS_KEY_ID      - Aliyun AccessKey ID
 *   ALIYUN_OSS_ACCESS_KEY_SECRET  - Aliyun AccessKey Secret
 *   ALIYUN_OSS_BUCKET             - Bucket name (e.g. "wisp-releases")
 *   ALIYUN_OSS_ENDPOINT           - Regional endpoint host (e.g. "oss-cn-hangzhou.aliyuncs.com")
 *
 * Optional environment variables:
 *   ALIYUN_OSS_PUBLIC_URL         - Public base URL (defaults to https://<bucket>.<endpoint>)
 *   ALIYUN_OSS_PREFIX             - Key prefix inside bucket (defaults to "wisp")
 *   WISP_VERSION                  - Release version without leading "v" (defaults to package.json version)
 *   WISP_RELEASE_NOTES            - Release notes shown inside Wisp update dialog
 *   ARTIFACTS_DIR                 - Root directory containing built .dmg / .app.tar.gz / .sig files
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function contentTypeFor(fileName) {
  if (fileName.endsWith('.json')) return 'application/json; charset=utf-8';
  if (fileName.endsWith('.dmg')) return 'application/x-apple-diskimage';
  if (fileName.endsWith('.exe')) return 'application/vnd.microsoft.portable-executable';
  if (fileName.endsWith('.zip')) return 'application/zip';
  if (fileName.endsWith('.tar.gz')) return 'application/gzip';
  if (fileName.endsWith('.sig')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

async function ossPutObject({
  accessKeyId,
  accessKeySecret,
  bucket,
  endpoint,
  objectKey,
  body,
  contentType,
  cacheControl,
}) {
  const normalizedKey = objectKey.replace(/^\/+/, '');
  const date = new Date().toUTCString();
  const canonicalResource = `/${bucket}/${normalizedKey}`;
  const stringToSign = `PUT\n\n${contentType}\n${date}\n${canonicalResource}`;
  const signature = crypto
    .createHmac('sha1', accessKeySecret)
    .update(stringToSign)
    .digest('base64');

  const url = `https://${bucket}.${endpoint}/${normalizedKey}`;
  const headers = {
    Date: date,
    'Content-Type': contentType,
    Authorization: `OSS ${accessKeyId}:${signature}`,
  };
  if (cacheControl) {
    headers['Cache-Control'] = cacheControl;
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OSS PUT ${normalizedKey} failed (${res.status}): ${errText}`);
  }
  console.log(`Uploaded -> ${url}`);
}

async function main() {
  const accessKeyId = requiredEnv('ALIYUN_OSS_ACCESS_KEY_ID');
  const accessKeySecret = requiredEnv('ALIYUN_OSS_ACCESS_KEY_SECRET');
  const bucket = requiredEnv('ALIYUN_OSS_BUCKET');
  const endpoint = requiredEnv('ALIYUN_OSS_ENDPOINT').replace(/^https?:\/\//, '');
  const publicBase = (
    process.env.ALIYUN_OSS_PUBLIC_URL?.trim() || `https://${bucket}.${endpoint}`
  ).replace(/\/+$/, '');
  const prefix = (process.env.ALIYUN_OSS_PREFIX?.trim() || 'wisp').replace(/^\/+|\/+$/g, '');

  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  const version = (process.env.WISP_VERSION?.trim() || pkg.version).replace(/^v/, '');
  const notes =
    process.env.WISP_RELEASE_NOTES?.trim() || `Wisp v${version} release`;
  const artifactsDir = path.resolve(process.env.ARTIFACTS_DIR || 'src-tauri/target');

  const files = walkFiles(artifactsDir);
  const platforms = {};

  const uploadIfExists = async (localFile, remoteRelName) => {
    const objectKey = `${prefix}/v${version}/${remoteRelName}`;
    const body = fs.readFileSync(localFile);
    await ossPutObject({
      accessKeyId,
      accessKeySecret,
      bucket,
      endpoint,
      objectKey,
      body,
      contentType: contentTypeFor(remoteRelName),
      cacheControl: 'public, max-age=31536000, immutable',
    });
    return `${publicBase}/${objectKey}`;
  };

  for (const arch of [
    { key: 'darwin-aarch64', marker: 'aarch64', dmgHint: 'aarch64' },
    { key: 'darwin-x86_64', marker: 'x86_64', dmgHint: 'x64' },
  ]) {
    const dmg = files.find(
      (f) => f.endsWith('.dmg') && (f.includes(arch.marker) || f.includes(arch.dmgHint))
    );
    if (dmg) {
      await uploadIfExists(dmg, `Wisp_${version}_${arch.dmgHint}.dmg`);
    }

    const tarGz = files.find(
      (f) => f.endsWith('.app.tar.gz') && (f.includes(arch.marker) || f.includes(arch.dmgHint))
    );
    const sig = files.find(
      (f) => f.endsWith('.app.tar.gz.sig') && (f.includes(arch.marker) || f.includes(arch.dmgHint))
    );

    if (tarGz && sig) {
      const tarUrl = await uploadIfExists(tarGz, `Wisp_${version}_${arch.dmgHint}.app.tar.gz`);
      const signature = fs.readFileSync(sig, 'utf8').trim();
      platforms[arch.key] = {
        signature,
        url: tarUrl,
      };
    }
  }

  // Windows x64 (NSIS installer + Tauri v2 updater signature)
  const winSetupExe = files.find((f) => f.endsWith('-setup.exe'));
  let winExeUrl = null;
  if (winSetupExe) {
    winExeUrl = await uploadIfExists(winSetupExe, `Wisp_${version}_x64-setup.exe`);
  }

  const winNsisZip = files.find((f) => f.endsWith('.nsis.zip'));
  const winNsisZipSig = files.find((f) => f.endsWith('.nsis.zip.sig'));
  const winExeSig = files.find((f) => f.endsWith('-setup.exe.sig'));

  if (winNsisZip && winNsisZipSig) {
    const zipUrl = await uploadIfExists(winNsisZip, `Wisp_${version}_x64-setup.nsis.zip`);
    platforms['windows-x86_64'] = {
      signature: fs.readFileSync(winNsisZipSig, 'utf8').trim(),
      url: zipUrl,
    };
  } else if (winExeUrl && winExeSig) {
    platforms['windows-x86_64'] = {
      signature: fs.readFileSync(winExeSig, 'utf8').trim(),
      url: winExeUrl,
    };
  }

  if (Object.keys(platforms).length > 0) {
    const manifest = {
      version,
      notes,
      pub_date: new Date().toISOString(),
      platforms,
    };
    await ossPutObject({
      accessKeyId,
      accessKeySecret,
      bucket,
      endpoint,
      objectKey: `${prefix}/latest.json`,
      body: JSON.stringify(manifest, null, 2),
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache, no-store, must-revalidate',
    });
    console.log(`Published updater manifest -> ${publicBase}/${prefix}/latest.json`);
  } else {
    console.log('No signed updater artifacts found; skipped latest.json.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
