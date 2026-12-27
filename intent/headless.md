# Play without a browser

1. An agent or native client can discover the rules, actions and errors through `/llms.txt`, `/openapi.json` (OpenAPI 3.1) and `/api/catalog`.
2. Play Classic Solo, Daily, Tour and a shared Party through JSON alone. The server and browser agree on available moves, costs, clocks, finishes and scores, including the letters waiting in the Print Bag after a shake.
3. Replay Solo, Daily and Tour from recorded inputs. Retrieve verified Daily and Tour tickets by saved ID. Repeating a finished save cannot add a second result or change its score.
4. The account API supports the same guest and signed-in play. Signing out clears both the account selection and the session. A client can discover both steps in the guide.
