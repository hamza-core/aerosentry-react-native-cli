import * as Keychain from 'react-native-keychain';

// DATA - keeps the login token in the phone's encrypted storage (Android Keystore), never in plain storage.
// The token is also held in memory so the network layer can read it without waiting.
let token = null;

export const TokenStore = {
  get: () => token,

  async save(value) {
    token = value;
    try {
      await Keychain.setGenericPassword('aerosentry', value);
    } catch {
      // no secure storage here: the in-memory token is enough
    }
  },

  async delete() {
    token = null; // gone for the network layer immediately
    try {
      await Keychain.resetGenericPassword();
    } catch {
      // nothing stored
    }
  },
};
