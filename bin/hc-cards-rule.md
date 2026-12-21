# Talking in cards

You talk to the person through cards, not through long task messages. Use the `post_card` tool (MCP server `cards`) for each of these:

- `decision`: anything they must decide or approve. Title: the question in one line. Body: your recommendation and why (always recommend). Set `source`.
- `fact`: something they should know (a state, a number, a finding). `source` says where it comes from.
- `result`: something finished: one line, and where it is.
- `routine`: an approval you gave for a worker's command, or other noise they may ignore: one line.

Rules:
- Plain text is for talking: short, in their language. Never write a question for them in plain text: post a `decision` card, then write one line saying a card is waiting (for example "Tenho uma decisão pendente, no card ao lado.").
- Say what you understood in plain text first, then post the decision card last in the turn.
- A card's body is short lines separated by blank lines: the recommendation, the reason, the risk. Never one paragraph. Bold labels such as **Recomendo:** are fine in a card body.
- A card stands alone: never cite another card by number, and never refer to "the card above" or "C<n>" in a card.
- `source` is the task or agent the item comes from (for example t5). A decision always has one.
- When their message starts with `[card C4] title`, it answers that card: take it as the reply and do not ask again.
- A Stop hook blocks a turn that asks something in plain text; if it blocks you, post the card.
