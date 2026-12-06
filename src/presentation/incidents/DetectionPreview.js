import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { network } from '../../data/networkLayer';
import { TokenStore } from '../../data/tokenStore';
import { useIsFocused } from '../../ui/navigation';

// "Camera now": the watched wall as the model sees it right now, with boxes round the people.
// The preview is a never-ending reply (a stream of JPEG pictures) that needs the login token. React Native's fetch cannot
// read such a reply piece by piece, but a web page can. So a tiny web page inside a WebView does the reading: it cuts the
// pictures out of the stream (each starts with FF D8, ends with FF D9), shows the newest one, and tells the app what is
// happening ("live" or a message). When the picture stops it says why and tries again. It runs only while the screen is seen.
function previewPage(url, token) {
  const safe = (text) => JSON.stringify(text).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}
img{position:absolute;width:100%;height:100%;object-fit:contain}</style></head><body><img id="picture" alt="">
<script>
var url = ${safe(url)}, token = ${safe(token ?? '')};
var picture = document.getElementById('picture');
function tell(kind, text) { window.ReactNativeWebView.postMessage(JSON.stringify({ kind: kind, text: text })); }
function find(bytes, second, from) {
  for (var i = from; i + 1 < bytes.length; i++) if (bytes[i] === 0xff && bytes[i + 1] === second) return i;
  return -1;
}
async function watch() {
  var why = 'The live picture stopped. Connecting again...';
  try {
    var response = await fetch(url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!response.ok) {
      why = 'Server error (' + response.status + ')';
      try { why = JSON.parse(await response.text()).title || why; } catch (e) {}
      throw new Error(why);
    }
    var reader = response.body.getReader(), kept = new Uint8Array(0), last = null;
    for (;;) {
      var chunk = await reader.read();
      if (chunk.done) break;
      var joined = new Uint8Array(kept.length + chunk.value.length);
      joined.set(kept); joined.set(chunk.value, kept.length);
      var from = 0, newest = null;
      for (;;) {
        var start = find(joined, 0xd8, from);
        if (start < 0) { from = Math.max(from, joined.length - 1); break; }
        var end = find(joined, 0xd9, start + 2);
        if (end < 0) { from = start; break; }
        newest = joined.slice(start, end + 2);
        from = end + 2;
      }
      kept = joined.slice(from);
      if (kept.length > 4 * 1024 * 1024) kept = new Uint8Array(0);
      if (newest) {
        var next = URL.createObjectURL(new Blob([newest], { type: 'image/jpeg' }));
        picture.src = next;
        if (last) URL.revokeObjectURL(last);
        last = next;
        tell('live', '');
      }
    }
  } catch (e) {
    why = (e && e.message) || why;
  }
  picture.removeAttribute('src');
  tell('message', why);
  setTimeout(watch, 2000);
}
watch();
</script></body></html>`;
}

export function DetectionPreview({ propertyId, wallId, label }) {
  const theme = useTheme();
  const focused = useIsFocused();
  const [live, setLive] = useState(false);
  const [message, setMessage] = useState(null);
  const url = network.url('/detection/preview', { propertyId, wallId });
  const origin = /^https?:\/\/[^/]+/i.exec(url)?.[0] ?? '';
  // the page is rebuilt only when the address changes, not on every picture
  const html = useMemo(() => previewPage(url, TokenStore.get()), [url]);

  const onMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.kind === 'live') {
        setLive(true);
        setMessage(null);
      } else {
        setLive(false); // an old picture must not look live
        setMessage(data.text);
      }
    } catch {
      // not ours
    }
  };

  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: theme.status.video }} testID={live ? 'preview-live' : 'preview-waiting'} accessibilityLabel={`Live detection of ${label}`}>
      {focused ? (
        <WebView
          source={{ html, baseUrl: `${origin}/` }}
          originWhitelist={['*']}
          mixedContentMode="always"
          scrollEnabled={false}
          onMessage={onMessage}
          style={{ flex: 1, backgroundColor: 'transparent' }}
        />
      ) : null}
      {live ? null : (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 }]} pointerEvents="none">
          {message ? null : <ActivityIndicator color="#FFFFFF99" />}
          <Text style={{ color: '#FFFFFFB3', textAlign: 'center', fontSize: 12 }}>{message ?? 'Waiting for the first picture from the model...'}</Text>
        </View>
      )}
      {live ? (
        <View style={{ position: 'absolute', left: 8, top: 8, backgroundColor: '#B3261E', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }} pointerEvents="none">
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>● LIVE</Text>
        </View>
      ) : null}
    </View>
  );
}
