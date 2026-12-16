# What should an AI engineer ask first after an API timeout?

Ask first: "Did this operation already take effect?" A timeout only means the caller did not get the result in time. If an AI agent cancels an order on someone's behalf, it should look up the status of the original request and make sure a retry cannot refund twice before deciding what to do next.

A user clicks cancel, the screen spins for ten seconds, and then a timeout appears. The server may already have refunded the order, or it may never have received the request. The screen alone cannot tell the two apart.

## Draw "unknown" into the flow

The PM defines the outcome the user wants to know. UX draws "confirming" as its own state so the user can return to the order page and see progress. SA adds the rule: while the cancellation result is uncertain, the system may only say "confirming", never declare failure.

## Make retry ownership explicit

SD writes into the API spec how a resent operation is recognized, which states can be queried and when retries stop. The DBA then checks the transaction boundary and the uniqueness constraint. Even if two requests arrive at the same moment, only one refund record may exist.

## Turn the requirement into an acceptance example

QA can design one test. The first request is booked, but its response never arrives. After the user clicks cancel again, the interface shows the final state and the ledger still holds exactly one refund. SRE tracks how many orders stay in "confirming" for too long.

At this point one requirement maps to a screen state, an interface contract, a data constraint, a test and a monitor. When you review AI-generated work, you can check each item along this path.
