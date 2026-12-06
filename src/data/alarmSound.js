import { Vibration } from 'react-native';
import Sound from 'react-native-sound';

// DATA - the alarm: a two-tone siren and vibration. The sound file is inside the app (assets/siren.wav, one second that
// repeats), so nothing is downloaded. react-native-sound plays it (the file is copied to android/app/src/main/res/raw/siren.wav).
// It stops by itself after a while.
const longestMs = 30000;

export class SirenSound {
  player = null;
  limit = null;
  playing = false;

  start() {
    this.stop();
    this.playing = true;
    Vibration.vibrate([0, 700, 600], true); // repeats until cancelled
    this.limit = setTimeout(() => this.stop(), longestMs);
    try {
      Sound.setCategory('Playback');
      const sound = new Sound('siren.wav', Sound.MAIN_BUNDLE, (error) => {
        if (error || this.player !== sound || !this.playing) return;
        sound.setNumberOfLoops(-1); // -1 = repeat until stopped
        sound.setVolume(1);
        sound.play();
      });
      this.player = sound;
    } catch {
      // no sound on this phone: the pop-up and the vibration still work
    }
  }

  stop() {
    this.playing = false;
    Vibration.cancel();
    clearTimeout(this.limit);
    const player = this.player;
    this.player = null;
    if (!player) return;
    try {
      player.stop();
      player.release();
    } catch {
      // already gone
    }
  }
}
