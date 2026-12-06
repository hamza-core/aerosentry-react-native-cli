import RNFS from 'react-native-fs';

// DATA - face pictures are private: delete them from the phone as soon as they are not needed.
export function discardPictures(pictures) {
  (pictures ?? []).forEach((picture) => {
    const path = String(picture.uri).replace(/^file:\/\//, '');
    RNFS.unlink(path).catch(() => {
      // already gone
    });
  });
}
