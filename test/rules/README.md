# Firestore rules tests

Checks `firestore.rules` against the Firestore emulator: youth/COPPA registration data, judges and the PIN,
moderators, payments and check-in, sponsors and prizes, and the driver garage.

Run from the repo root (needs Java 21+):

    npm ci --prefix test/rules
    npx --prefix test/rules firebase emulators:exec --only firestore --project demo-switchback "node --test 'test/rules/*.test.mjs'"

or `npm test` inside `test/rules`.

Tests marked `todo` with "FINDING" show something the rules allow today that they probably shouldn't. They are
reported but don't fail the run. When a rule is tightened, remove the `todo` so the test guards it.

Remember: rule changes only take effect once `firestore.rules` is published to Firebase.
