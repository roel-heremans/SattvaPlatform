// Tests firestore.rules against the Firestore emulator. Run: npm run test:rules
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp, collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs,
  query, serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch,
} from 'firebase/firestore';

const LONG_AGO = Timestamp.fromDate(new Date('2026-01-01T10:00:00Z'));
const FAKE_VIDEO_ID = 'FAKE_vid-01';
const OTHER_FAKE_VIDEO_ID = 'FAKE_vid-02';

// Program "closed" is set to invite, "opened" to open, and "unset" has no document.
const PEOPLE = {
  'signed out': null,
  'unconfirmed': { uid: 'una', email: 'una@example.com', email_verified: false },
  'confirmed but uninvited': { uid: 'carl', email: 'carl@example.com', email_verified: true },
  'confirmed and invited': { uid: 'ines', email: 'ines@example.com', email_verified: true },
  'admin': { uid: 'boss', email: 'boss@example.com', email_verified: true },
};
const EVERYONE = Object.keys(PEOPLE);
const SIGNED_IN = EVERYONE.filter((name) => PEOPLE[name]);
const CONFIRMED = SIGNED_IN.filter((name) => PEOPLE[name].email_verified);

let env;

before(async () => {
  setLogLevel('silent'); // Denied requests are expected here.
  env = await initializeTestEnvironment({
    projectId: 'demo-sattva',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});

after(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    const batch = writeBatch(db);
    for (const { uid, email } of [...Object.values(PEOPLE).filter(Boolean), { uid: 'olga', email: 'olga@example.com' }]) {
      batch.set(doc(db, 'members', uid), storedMember(email));
    }
    batch.set(doc(db, 'admins/boss'), {});
    batch.set(doc(db, 'invites/ines@example.com'), { addedAt: LONG_AGO });
    batch.set(doc(db, 'programs/closed'), { access: 'invite' });
    batch.set(doc(db, 'programs/opened'), { access: 'open' });
    batch.set(doc(db, 'buyers/blissbody_bea@example.com'), {
      program: 'blissbody', email: 'bea@example.com', source: 'paypal', orderId: 'ORDER1', addedAt: LONG_AGO,
    });
    for (const program of ['closed', 'opened', 'unset', 'blissbody']) {
      batch.set(doc(db, `videos/${program}_one`), { program, youtubeId: FAKE_VIDEO_ID });
    }
    await batch.commit();
  });
});

function seed(write) {
  return env.withSecurityRulesDisabled((context) => write(context.firestore()));
}

function as(person) {
  if (!person) return env.unauthenticatedContext().firestore();
  const { uid, ...token } = person;
  return env.authenticatedContext(uid, token).firestore();
}

const asNamed = (name) => as(PEOPLE[name]);

function storedMember(email, changes = {}) {
  return {
    name: 'Someone', email, contactOk: false, contactOkAt: LONG_AGO,
    wordingVersion: 'v1', createdAt: LONG_AGO, ...changes,
  };
}

function newMember(email, changes = {}) {
  return storedMember(email, {
    contactOkAt: serverTimestamp(), createdAt: serverTimestamp(), ...changes,
  });
}

// One test per person: those in `allowed` must succeed, everybody else must be denied.
function eachPerson(action, people, allowed, attempt) {
  for (const name of people) {
    const ok = allowed.includes(name);
    test(`${name} ${ok ? 'can' : 'cannot'} ${action}`, async () => {
      const request = attempt(asNamed(name), PEOPLE[name]);
      await (ok ? assertSucceeds(request) : assertFails(request));
    });
  }
}

describe('members', () => {
  eachPerson('read their own record', SIGNED_IN, SIGNED_IN,
    (db, { uid }) => getDoc(doc(db, 'members', uid)));
  eachPerson("read someone else's record", EVERYONE, ['admin'],
    (db) => getDoc(doc(db, 'members/olga')));
  eachPerson('list members', EVERYONE, ['admin'],
    (db) => getDocs(collection(db, 'members')));
  eachPerson('update their own record', SIGNED_IN, CONFIRMED,
    (db, { uid }) => updateDoc(doc(db, 'members', uid), { name: 'New Name' }));
  eachPerson("update someone else's record", EVERYONE, [],
    (db) => updateDoc(doc(db, 'members/olga'), { name: 'New Name' }));
  // With their own email in it, only the uid check stands in the way.
  eachPerson("take over someone else's record", SIGNED_IN, [],
    (db, { email }) => updateDoc(doc(db, 'members/olga'), { email }));
  eachPerson('delete their own record', SIGNED_IN, SIGNED_IN,
    (db, { uid }) => deleteDoc(doc(db, 'members', uid)));
  eachPerson("delete someone else's record", EVERYONE, ['admin'],
    (db) => deleteDoc(doc(db, 'members/olga')));
  eachPerson('create a record for another uid', EVERYONE, [],
    (db, person) => setDoc(doc(db, 'members/new'), newMember(person?.email ?? 'new@example.com')));

  eachPerson('create their own record', SIGNED_IN, CONFIRMED, async (db, { uid, email }) => {
    await seed((admin) => deleteDoc(doc(admin, 'members', uid)));
    return setDoc(doc(db, 'members', uid), newMember(email));
  });

  test('a member cannot list members by filtering on their own email', () =>
    assertFails(getDocs(query(collection(asNamed('unconfirmed'), 'members'),
      where('email', '==', 'una@example.com')))));

  describe('creating', () => {
    const ana = { uid: 'ana', email: 'Ana@Example.com', email_verified: true };
    const create = (data, person = ana) => setDoc(doc(as(person), 'members/ana'), data);
    const without = (field) => {
      const data = newMember(ana.email);
      delete data[field];
      return data;
    };

    test('the email exactly as in the sign-in token is accepted', () =>
      assertSucceeds(create(newMember('Ana@Example.com'))));
    test('contact permission can be given straight away', () =>
      assertSucceeds(create(newMember(ana.email, { contactOk: true }))));
    test('a name of 1 character is accepted', () =>
      assertSucceeds(create(newMember(ana.email, { name: 'A' }))));
    test('a name of 100 characters is accepted', () =>
      assertSucceeds(create(newMember(ana.email, { name: 'é'.repeat(100) }))));
    for (const name of ['李', '🧘', 'أنا', '.', ' Ana ', 'Ana de Souza', '\u3000Ana\u00A0']) {
      test(`the name ${JSON.stringify(name)} is accepted`, () =>
        assertSucceeds(create(newMember(ana.email, { name }))));
    }
    test('a wordingVersion of 1 character is accepted', () =>
      assertSucceeds(create(newMember(ana.email, { wordingVersion: '1' }))));
    test('a wordingVersion of 20 characters is accepted', () =>
      assertSucceeds(create(newMember(ana.email, { wordingVersion: 'v'.repeat(20) }))));

    const refused = {
      'another email': newMember('other@example.com'),
      'the email in different capitals': newMember('ana@example.com'),
      'an empty name': newMember(ana.email, { name: '' }),
      'a name made only of spaces': newMember(ana.email, { name: '   ' }),
      'a name made only of no-break spaces': newMember(ana.email, { name: '\u00A0\u00A0' }),
      'a name made only of wide spaces': newMember(ana.email, { name: '\u3000' }),
      'a name of 101 characters': newMember(ana.email, { name: 'a'.repeat(101) }),
      'a name that is a list': newMember(ana.email, { name: ['Ana'] }),
      'contactOk as text': newMember(ana.email, { contactOk: 'true' }),
      'wordingVersion as a number': newMember(ana.email, { wordingVersion: 1 }),
      'an empty wordingVersion': newMember(ana.email, { wordingVersion: '' }),
      'a wordingVersion of 21 characters': newMember(ana.email, { wordingVersion: 'v'.repeat(21) }),
      'an older contactOkAt': newMember(ana.email, { contactOkAt: LONG_AGO }),
      'an older createdAt': newMember(ana.email, { createdAt: LONG_AGO }),
      'an extra field': newMember(ana.email, { note: 'anything' }),
    };
    for (const field of Object.keys(newMember(ana.email))) refused[`no ${field}`] = without(field);
    for (const [what, data] of Object.entries(refused)) {
      test(`a record with ${what} is refused`, () => assertFails(create(data)));
    }

    test('a sign-in without an email cannot create a record', () =>
      assertFails(create(newMember(null), { uid: 'ana', email_verified: true })));
    test('a sign-in that says nothing about confirmation cannot create a record', () =>
      assertFails(create(newMember(ana.email), { uid: 'ana', email: ana.email })));
  });

  describe('updating', () => {
    const carl = PEOPLE['confirmed but uninvited'];
    const update = (changes, person = carl) => updateDoc(doc(as(person), 'members', carl.uid), changes);

    const accepted = {
      'contactOk with contactOkAt set to now': { contactOk: true, contactOkAt: serverTimestamp() },
      'wordingVersion with contactOkAt set to now': { wordingVersion: 'v2', contactOkAt: serverTimestamp() },
      'name together with contactOk': { name: 'Carl', contactOk: true, contactOkAt: serverTimestamp() },
    };
    for (const [what, changes] of Object.entries(accepted)) {
      test(`a member can change ${what}`, () => assertSucceeds(update(changes)));
    }

    const refused = {
      'contactOk without a new contactOkAt': { contactOk: true },
      'wordingVersion without a new contactOkAt': { wordingVersion: 'v2' },
      'contactOk with a made-up contactOkAt': { contactOk: true, contactOkAt: Timestamp.fromMillis(0) },
      'contactOkAt alone': { contactOkAt: serverTimestamp() },
      'createdAt': { createdAt: serverTimestamp() },
      'email': { email: 'other@example.com' },
      'the name to nothing': { name: '' },
      'the name to only spaces': { name: ' \n ' },
      'the name to only no-break and wide spaces': { name: '\u00A0\u3000' },
      'the name to 101 characters': { name: 'a'.repeat(101) },
      'wordingVersion to 21 characters': { wordingVersion: 'v'.repeat(21), contactOkAt: serverTimestamp() },
      'contactOk to text': { contactOk: 'yes', contactOkAt: serverTimestamp() },
      'the record by adding a field': { note: 'anything' },
      'the record by removing a field': { name: deleteField() },
    };
    for (const [what, changes] of Object.entries(refused)) {
      test(`a member cannot change ${what}`, () => assertFails(update(changes)));
    }

    test('withdrawing contact permission works', async () => {
      await seed((db) => updateDoc(doc(db, 'members/carl'), { contactOk: true }));
      await assertSucceeds(update({ contactOk: false, contactOkAt: serverTimestamp() }));
    });
    test('after the sign-in email changed, the record can follow it', () =>
      assertSucceeds(update({ email: 'carl.new@example.com' }, { ...carl, email: 'carl.new@example.com' })));
    test('after the sign-in email changed, the old email cannot be kept', () =>
      assertFails(update({ name: 'Carl' }, { ...carl, email: 'carl.new@example.com' })));
  });
});

describe('invites', () => {
  eachPerson('read an invite', EVERYONE, ['admin'],
    (db) => getDoc(doc(db, 'invites/ines@example.com')));
  eachPerson('list invites', EVERYONE, ['admin'],
    (db) => getDocs(collection(db, 'invites')));
  eachPerson('add an invite', EVERYONE, ['admin'],
    (db) => setDoc(doc(db, 'invites/new@example.com'), { addedAt: serverTimestamp() }));
  eachPerson('change an invite', EVERYONE, ['admin'],
    (db) => updateDoc(doc(db, 'invites/ines@example.com'), { addedAt: serverTimestamp() }));
  eachPerson('remove an invite', EVERYONE, ['admin'],
    (db) => deleteDoc(doc(db, 'invites/ines@example.com')));

  const add = (id, data = { addedAt: serverTimestamp() }) =>
    setDoc(doc(asNamed('admin'), 'invites', id), data);

  for (const id of ["first.o'last+yoga@mail.example.com", 'a@b.co']) {
    test(`${id} is accepted`, () => assertSucceeds(add(id)));
  }
  for (const id of [
    'New@example.com', 'new@Example.com', ' new@example.com', 'new@example.com ', 'new@example.com\n',
    'new@example', 'new.example.com', '@example.com', 'new@', 'a@b@example.com',
    'new@example..com', 'a@example.com,b@example.com',
  ]) {
    test(`${JSON.stringify(id)} is refused`, () => assertFails(add(id)));
  }

  test('an invite without addedAt is refused', () => assertFails(add('new@example.com', {})));
  test('an invite with a text date is refused', () =>
    assertFails(add('new@example.com', { addedAt: '2026-01-01' })));
  test('an invite with an extra field is refused', () =>
    assertFails(add('new@example.com', { addedAt: serverTimestamp(), note: 'anything' })));

  test('an admin can add 100 invites in one batch', async () => {
    const db = asNamed('admin');
    const batch = writeBatch(db);
    for (let i = 0; i < 100; i += 1) {
      batch.set(doc(db, `invites/person${i}@example.com`), { addedAt: serverTimestamp() });
    }
    await assertSucceeds(batch.commit());
  });
});

describe('programs', () => {
  eachPerson('read a program', EVERYONE, ['admin'],
    (db) => getDoc(doc(db, 'programs/opened')));
  eachPerson('list programs', EVERYONE, ['admin'],
    (db) => getDocs(collection(db, 'programs')));
  eachPerson('add a program', EVERYONE, ['admin'],
    (db) => setDoc(doc(db, 'programs/new-one'), { access: 'open' }));
  eachPerson('change the access of a program', EVERYONE, ['admin'],
    (db) => updateDoc(doc(db, 'programs/closed'), { access: 'open' }));
  eachPerson('remove a program', EVERYONE, ['admin'],
    (db) => deleteDoc(doc(db, 'programs/closed')));

  const refused = {
    'another access value': ['closed', { access: 'public' }],
    'no access value': ['closed', {}],
    'an extra field': ['closed', { access: 'open', note: 'anything' }],
    'an underscore in its ID': ['new_one', { access: 'open' }],
    'a capital in its ID': ['New', { access: 'open' }],
  };
  for (const [what, [id, data]] of Object.entries(refused)) {
    test(`a program with ${what} is refused`, () =>
      assertFails(setDoc(doc(asNamed('admin'), 'programs', id), data)));
  }
});

describe('videos', () => {
  eachPerson('read a video of an invite program', EVERYONE, ['confirmed and invited', 'admin'],
    (db) => getDoc(doc(db, 'videos/closed_one')));
  eachPerson('read a video of an open program', EVERYONE,
    ['confirmed but uninvited', 'confirmed and invited', 'admin'],
    (db) => getDoc(doc(db, 'videos/opened_one')));
  eachPerson('read a video of a program without a setting', EVERYONE, ['confirmed and invited', 'admin'],
    (db) => getDoc(doc(db, 'videos/unset_one')));
  eachPerson('list videos', EVERYONE, ['admin'],
    (db) => getDocs(collection(db, 'videos')));
  eachPerson('list the videos of an open program', EVERYONE, ['admin'],
    (db) => getDocs(query(collection(db, 'videos'), where('program', '==', 'opened'))));
  eachPerson('add a video', EVERYONE, ['admin'],
    (db) => setDoc(doc(db, 'videos/opened_two'), { program: 'opened', youtubeId: FAKE_VIDEO_ID }));
  eachPerson('change a video', EVERYONE, ['admin'],
    (db) => updateDoc(doc(db, 'videos/opened_one'), { youtubeId: OTHER_FAKE_VIDEO_ID }));
  eachPerson('remove a video', EVERYONE, ['admin'],
    (db) => deleteDoc(doc(db, 'videos/opened_one')));

  test('an invited person who has not confirmed their email cannot read a video', () =>
    assertFails(getDoc(doc(as({ ...PEOPLE['confirmed and invited'], email_verified: false }), 'videos/closed_one'))));
  test('an invited person whose token says nothing about confirmation cannot read a video', () =>
    assertFails(getDoc(doc(as({ uid: 'ines', email: 'ines@example.com' }), 'videos/closed_one'))));
  test('a confirmed sign-in without an email cannot read a video', () =>
    assertFails(getDoc(doc(as({ uid: 'x', email_verified: true }), 'videos/closed_one'))));
  test('capitals in the sign-in email do not matter for the invite', async () => {
    await seed((db) => setDoc(doc(db, 'invites/ana@example.com'), { addedAt: LONG_AGO }));
    await assertSucceeds(getDoc(doc(
      as({ uid: 'ana', email: 'Ana@Example.com', email_verified: true }), 'videos/closed_one')));
  });
  test('slashes in an email cannot point the invite check at another document', async () => {
    // With the slashes taken as a path, this address would name a document that exists.
    await seed((db) => setDoc(doc(db, 'invites/x/y/ana@example.com'), {}));
    await assertFails(getDoc(doc(
      as({ uid: 'ana', email: 'x/y/ana@example.com', email_verified: true }), 'videos/closed_one')));
  });
  test('removing the invite ends access', async () => {
    await seed((db) => deleteDoc(doc(db, 'invites/ines@example.com')));
    await assertFails(getDoc(doc(asNamed('confirmed and invited'), 'videos/closed_one')));
  });

  for (const [name, id] of [
    ['confirmed and invited', 'closed_missing'],
    ['confirmed but uninvited', 'opened_missing'],
  ]) {
    test(`${name}: a missing video is "not found", not "denied"`, async () => {
      const snapshot = await assertSucceeds(getDoc(doc(asNamed(name), 'videos', id)));
      assert.equal(snapshot.exists(), false);
    });
  }
  test('a missing video of an invite program is denied to an uninvited member', () =>
    assertFails(getDoc(doc(asNamed('confirmed but uninvited'), 'videos/closed_missing'))));
  // The rules refuse such documents, but someone can still type them in the Firebase console.
  for (const [what, data] of Object.entries({
    'no access value': {},
    'an unknown access value': { access: 'everyone' },
    'a capital in its access value': { access: 'Open' },
    'an access value that is not text': { access: true },
  })) {
    test(`a program with ${what} counts as by invitation`, async () => {
      await seed((db) => setDoc(doc(db, 'programs/unset'), data));
      await assertFails(getDoc(doc(asNamed('confirmed but uninvited'), 'videos/unset_one')));
      await assertSucceeds(getDoc(doc(asNamed('confirmed and invited'), 'videos/unset_one')));
    });
  }
  test('the stored program does not decide access, the document ID does', async () => {
    await seed((db) => setDoc(doc(db, 'videos/closed_one'), { program: 'opened', youtubeId: FAKE_VIDEO_ID }));
    await assertFails(getDoc(doc(asNamed('confirmed but uninvited'), 'videos/closed_one')));
  });

  const good = { program: 'closed', youtubeId: FAKE_VIDEO_ID };
  const refused = {
    'an ID without an underscore': ['closed', good],
    'an ID with two underscores': ['closed_one_two', good],
    'an ID without a session': ['closed_', good],
    'an ID without a program': ['_one', { ...good, program: '' }],
    'a capital in its ID': ['closed_One', good],
    'a program that does not match its ID': ['closed_two', { ...good, program: 'opened' }],
    'no program': ['closed_two', { youtubeId: FAKE_VIDEO_ID }],
    'no youtubeId': ['closed_two', { program: 'closed' }],
    'a youtubeId of 10 characters': ['closed_two', { ...good, youtubeId: 'FAKE_vid-0' }],
    'a youtubeId of 12 characters': ['closed_two', { ...good, youtubeId: 'FAKE_vid-012' }],
    'a youtubeId with another character': ['closed_two', { ...good, youtubeId: 'FAKE_vid/01' }],
    'a line break after its youtubeId': ['closed_two', { ...good, youtubeId: `${FAKE_VIDEO_ID}\n` }],
    'a youtubeId that is a number': ['closed_two', { ...good, youtubeId: 12345678901 }],
    'an extra field': ['closed_two', { ...good, note: 'anything' }],
  };
  for (const [what, [id, data]] of Object.entries(refused)) {
    test(`a video with ${what} is refused`, () =>
      assertFails(setDoc(doc(asNamed('admin'), 'videos', id), data)));
  }
});

describe('courses for sale', () => {
  const bea = { uid: 'bea', email: 'Bea@Example.com', email_verified: true };
  const video = (person) => getDoc(doc(as(person), 'videos/blissbody_one'));

  eachPerson('read a video without buying the course', EVERYONE, ['admin'],
    (db) => getDoc(doc(db, 'videos/blissbody_one')));
  test('a buyer can read a video, whatever the capitals in their address', () => assertSucceeds(video(bea)));
  test('a buyer who has not confirmed their address cannot', () => assertFails(video({ ...bea, email_verified: false })));
  test('a confirmed sign-in without an address cannot', () => assertFails(video({ uid: 'x', email_verified: true })));
  test('a buyer gets nothing else with it', () => assertFails(getDoc(doc(as(bea), 'videos/closed_one'))));
  test('without the record, access ends', async () => {
    await seed((db) => deleteDoc(doc(db, 'buyers/blissbody_bea@example.com')));
    await assertFails(video(bea));
  });
  test('a setting typed in the console does not open a course', async () => {
    await seed((db) => setDoc(doc(db, 'programs/blissbody'), { access: 'open' }));
    await assertFails(video(PEOPLE['confirmed and invited']));
  });
  test('an address with slashes cannot point at another document', async () => {
    await seed((db) => setDoc(doc(db, 'buyers/blissbody_x/y/ana@example.com'), {}));
    await assertFails(video({ uid: 'ana', email: 'x/y/ana@example.com', email_verified: true }));
  });
  test('an admin cannot open a course to everyone', () =>
    assertFails(setDoc(doc(asNamed('admin'), 'programs/blissbody'), { access: 'open' })));

  eachPerson("read someone else's purchase", EVERYONE, ['admin'],
    (db) => getDoc(doc(db, 'buyers/blissbody_bea@example.com')));
  eachPerson('look up their own purchase, also if there is none', SIGNED_IN, CONFIRMED,
    (db, { email }) => getDoc(doc(db, `buyers/blissbody_${email}`)));
  test('a buyer can look up their own purchase', () =>
    assertSucceeds(getDoc(doc(as(bea), 'buyers/blissbody_bea@example.com'))));
  eachPerson('list the buyers', EVERYONE, ['admin'], (db) => getDocs(collection(db, 'buyers')));
  eachPerson('take away a course', EVERYONE, ['admin'],
    (db) => deleteDoc(doc(db, 'buyers/blissbody_bea@example.com')));
  eachPerson('change a purchase', EVERYONE, [],
    (db) => updateDoc(doc(db, 'buyers/blissbody_bea@example.com'), { orderId: 'ORDER2' }));

  const gift = (changes = {}) => ({
    program: 'blissbody', email: 'new@example.com', source: 'admin', addedAt: serverTimestamp(), ...changes,
  });
  eachPerson('give a course', EVERYONE, ['admin'],
    (db) => setDoc(doc(db, 'buyers/blissbody_new@example.com'), gift()));
  eachPerson('give themselves a course', SIGNED_IN, ['admin'],
    (db, { email }) => setDoc(doc(db, `buyers/blissbody_${email}`), gift({ email })));

  const refused = {
    'another address than its ID': gift({ email: 'other@example.com' }),
    'another program than its ID': gift({ program: 'opened' }),
    'a made-up payment': gift({ source: 'paypal' }),
    'an extra field': gift({ orderId: 'ORDER1' }),
    'another date': gift({ addedAt: LONG_AGO }),
  };
  for (const [what, data] of Object.entries(refused)) {
    test(`a gift with ${what} is refused`, () =>
      assertFails(setDoc(doc(asNamed('admin'), 'buyers/blissbody_new@example.com'), data)));
  }
  for (const [what, program, email] of [['a program that is not for sale', 'opened', 'new@example.com'],
    ['capitals in the address', 'blissbody', 'New@example.com'], ['no real address', 'blissbody', 'new']]) {
    test(`a gift with ${what} is refused`, () =>
      assertFails(setDoc(doc(asNamed('admin'), `buyers/${program}_${email}`), gift({ program, email }))));
  }
});

describe('admins', () => {
  eachPerson('read their own admin marker', SIGNED_IN, SIGNED_IN,
    (db, { uid }) => getDoc(doc(db, 'admins', uid)));
  eachPerson("read someone else's admin marker", EVERYONE, [],
    (db) => getDoc(doc(db, 'admins/olga')));
  eachPerson('list admins', EVERYONE, [],
    (db) => getDocs(collection(db, 'admins')));
  eachPerson('make themselves admin', SIGNED_IN, [],
    (db, { uid }) => setDoc(doc(db, 'admins', uid), {}));
  eachPerson('make someone else admin', EVERYONE, [],
    (db) => setDoc(doc(db, 'admins/olga'), {}));
  eachPerson('remove an admin', EVERYONE, [],
    (db) => deleteDoc(doc(db, 'admins/boss')));

  const unconfirmedAdmin = { ...PEOPLE.admin, email_verified: false };
  test('an admin who has not confirmed their email cannot list members', () =>
    assertFails(getDocs(collection(as(unconfirmedAdmin), 'members'))));
  test('an admin who has not confirmed their email cannot add an invite', () =>
    assertFails(setDoc(doc(as(unconfirmedAdmin), 'invites/new@example.com'), { addedAt: serverTimestamp() })));
});

describe('anything else', () => {
  eachPerson('read an unknown collection', EVERYONE, [],
    (db) => getDoc(doc(db, 'other/thing')));
  eachPerson('write to an unknown collection', EVERYONE, [],
    (db) => setDoc(doc(db, 'other/thing'), { a: 1 }));
  eachPerson('write below a member record', EVERYONE, [],
    (db) => setDoc(doc(db, 'members/una/notes/one'), { a: 1 }));
  eachPerson('search all collections named videos', EVERYONE, [],
    (db) => getDocs(collectionGroup(db, 'videos')));
});
