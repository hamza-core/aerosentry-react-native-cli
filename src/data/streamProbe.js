import { AppError } from '../domain/errors';
import { cameraAddress, usesRtspPath } from '../domain/camera';
import { textToBase64 } from './base64';

// DATA - really tests a camera connection from the phone (used by "Test Stream").
//  - HTTP picture streams (phone apps, /video): waits for the first picture and measures the delay.
//    XMLHttpRequest is used because it can report a reply piece by piece (this reply never ends).
//  - RTSP paths (/h264.sdp), RTSP and ONVIF cameras: checks that the device answers on its port. React Native has
//    no raw sockets, so it sends a tiny web request: ANY answer (even "that is not a web server") means the device
//    is there; "failed to connect" or silence means it is not.

// The size of the first JPEG picture in these bytes: scan the markers until a "start of frame".
export function jpegSize(b) {
  if (b.length < 4) return null;
  let i = 0;
  while (i + 3 < b.length && !(b[i] === 0xff && b[i + 1] === 0xd8)) i++;
  i += 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = (b[i + 2] << 8) | b[i + 3];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + length;
  }
  return null;
}

// Waits for the first bytes of the picture stream. Plain React Native fetch waits for the whole reply (this one never
// ends), so XMLHttpRequest is used: it reports progress while the reply is still coming. The first bytes start with the
// picture header, so "something arrived" means the camera really sends pictures. (The picture size is not read here.)
function probePicture(camera, signal, started) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const done = (fn, value) => {
      request.abort();
      fn(value);
    };
    request.open('GET', camera.streamUrl);
    if (camera.username) request.setRequestHeader('Authorization', `Basic ${textToBase64(`${camera.username}:${camera.password}`)}`);
    request.onprogress = () => {
      if (request.status >= 200 && request.status < 300 && request.responseText.length > 0) {
        done(resolve, { resolution: 'Picture stream', latencyMs: Date.now() - started });
      }
    };
    request.onreadystatechange = () => {
      if (request.readyState === 2 && (request.status < 200 || request.status >= 300)) done(reject, new Error('refused'));
    };
    request.onerror = () => reject(new Error('failed to connect'));
    request.onabort = () => reject(new Error('abort'));
    signal.addEventListener('abort', () => request.abort());
    request.send();
  });
}

// The wording differs: Android says "failed to connect", iOS says "Could not connect to the server".
const notReachable = /failed to connect|could not connect|cannot connect|unable to resolve|hostname could not be found|appears to be offline|timeout|timed out|unreachable|refused|no route|abort|cancel/i;

async function probeDevice(camera, signal, started) {
  const answered = () => ({ resolution: 'Device reachable', latencyMs: Date.now() - started });
  try {
    await fetch(`http://${camera.host}:${camera.port}/`, { signal });
    return answered();
  } catch (e) {
    if (signal.aborted || notReachable.test(String(e?.message))) throw e;
    return answered(); // it answered, just not in HTTP
  }
}

export async function testStream(camera) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  const started = Date.now();
  try {
    const isHttp = /^https?:/i.test(camera.streamUrl);
    return await (isHttp && !usesRtspPath(camera) ? probePicture : probeDevice)(camera, abort.signal, started);
  } catch {
    throw new AppError(`The app could not reach ${cameraAddress(camera)}. Check that the camera is on and on the same network.`);
  } finally {
    clearTimeout(timer);
    abort.abort(); // closes the never-ending stream
  }
}
