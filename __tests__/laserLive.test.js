/**
 * Runs the Laser grid · live screen against a REAL backend that has an admin account with one laser grid
 * (4 x 4 beams, drone corner TopLeft) and one drone on it:
 *
 *   API_BASE=http://localhost:5079 EMAIL=apptest@aerosentry.test PASSWORD=AppTest123! npx jest __tests__/laserLive.test.js
 *
 * It taps cell (2,1): the screen must show "cell (2,1)", and the drone's pushed status must move it into that cell.
 */
jest.mock('react-native-keychain', () => ({ setGenericPassword: jest.fn(), resetGenericPassword: jest.fn(), getGenericPassword: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.setTimeout(60000);

import { act, create } from 'react-test-renderer';
import { PaperProvider } from 'react-native-paper';
import { Rect, Line } from 'react-native-svg';
import { alertLive } from '../src/data/alertLive';
import { network } from '../src/data/networkLayer';
import { TokenStore } from '../src/data/tokenStore';
import { LaserLiveScreen } from '../src/presentation/perimeter/LaserLiveScreen';
import { Session } from '../src/presentation/session';
import { lightTheme } from '../src/ui/theme';
import { Navigator } from '../src/ui/navigation';

const API = process.env.API_BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// every piece of text on the screen, each in quotes: '"Clear"', '"cell (2,1)"'
const allText = (tree) => {
  const out = [];
  const walk = (node) => {
    if (typeof node === 'string') out.push(`"${node}"`);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && node.children) node.children.forEach(walk);
  };
  walk(tree.toJSON());
  return out.join(' ');
};
async function waitFor(tree, check, seconds = 20) {
  for (let i = 0; i < seconds * 4; i++) {
    if (check(allText(tree))) return;
    await act(async () => { await sleep(250); });
  }
  throw new Error('timed out');
}

test('tap a cell: the intruder is in that cell and the drone flies there', async () => {
  // sign in straight against the server
  const login = await (await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.EMAIL, password: process.env.PASSWORD }) })).json();
  const token = login.token ?? login.accessToken;
  await TokenStore.save(token);
  await network.setServerUrl(API);
  const auth = { Authorization: `Bearer ${token}` };
  const [property] = await (await fetch(`${API}/api/v1/properties/list`, { headers: auth })).json();
  const grids = await (await fetch(`${API}/api/v1/laser-grids/list?propertyId=${property.id}`, { headers: auth })).json();
  Session.user = { id: 'u', name: 'App Test', email: process.env.EMAIL, role: 'admin' };
  Session.property = property;

  let tree;
  await act(async () => {
    tree = create(<PaperProvider theme={lightTheme}><Navigator><LaserLiveScreen grids={grids} /></Navigator></PaperProvider>);
  });
  await waitFor(tree, (t) => t.includes('"Clear"'));

  // tap cell (2,1): with the drone corner top-left it is drawing cell 2 across, 1 down (x = 44 + 2*64, y = 44 + 64)
  const cell = tree.root.findAll((n) => n.type === Rect && n.props.x === 44 + 2 * 64 && n.props.y === 44 + 64 && n.props.onPress)[0];
  await act(async () => { cell.props.onPress(); });
  await waitFor(tree, (t) => t.includes('"cell (2,1)"'));

  // the drone's status is pushed by the server; here we read it and hand it to the same listener the push uses
  for (let i = 0; i < 40; i++) {
    const drones = await (await fetch(`${API}/api/v1/drones/list?propertyId=${property.id}`, { headers: auth })).json();
    await act(async () => { alertLive.droneListeners.forEach((l) => l(drones[0].status)); });
    if (drones[0].status.status === 'Arrived') break;
    await sleep(500);
  }
  await waitFor(tree, (t) => t.includes('Over cell (2,1)'));

  // one beam: tap beam x0 -> only that column is cut
  const clear = async () => {
    const pressable = tree.root.findAll((n) => n.props.title === 'Clear all beams' && n.props.onPress)[0];
    await act(async () => { pressable.props.onPress(); });
    await waitFor(tree, (t) => t.includes('"Clear"'));
  };
  await clear();
  const beam = tree.root.findAll((n) => n.type === Line && n.props.strokeWidth === 18 && n.props.x1 === 44 + 64)[0];
  await act(async () => { beam.props.onPress(); });
  await waitFor(tree, (t) => t.includes('column x0 (no row yet)'));
  await clear();
  await act(async () => { tree.unmount(); });
});
