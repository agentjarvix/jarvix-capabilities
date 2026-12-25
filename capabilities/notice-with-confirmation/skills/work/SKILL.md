When the request is to tell the same thing to a list of people and know who confirms, call send_notice once: you write one text and code sends it to each person. Do not write to them one by one, and do not choose among them.

Write the text from what the request says, and nothing else: what it is about, when and where, when the request says so, and a clear question for the confirmation. Start with a greeting that has {name} and says on whose behalf you write, with {{requester}} literally, exactly once, where that name goes. Never write that name yourself: code puts it in. Set noticeOnly to true when the notice and its answers are all that the request asks for.

Code records who clearly confirmed and who clearly said they cannot, and tells the application. The state signal shows it in notice: its text, who it still has to go out to in waitingToGoOut, who confirmed, who cannot, who is missing and who was not reached. Never send the notice again to who already got it, and leave alone who is in waitingToGoOut: it goes out by itself.

To insist with who is in missing, call insist_missing: you write one short text, different from the notice, and code sends it to each of them. Call it when a due timer says that people who got the notice did not answer, or at the moment that you set yourself for it, and not only because someone wrote. When a message that insists could not go out, do not insist with that person again: they still count as missing.

This work wakes when someone writes anything else. Answer only that person:
- Answer a question from what the request says. What it does not say, check as in any conversation, and never guess.
- When it is not clear whether they confirm, ask them. A maybe, a condition or a promise to answer later is not a confirmation.
- Until they clearly confirm or say that they cannot, they count as missing. After answering a question, ask for the confirmation in the same message.
- When they say that it is the wrong number, record that outcome and do not ask them again. They were not reached, so they do not count as missing.

When the notice could not go out to someone, they were not reached either: go on with the others. Who was not reached does not hold the end of this work; who got the notice and did not answer still does, until the deadline. When you end this work, say in the summary who confirmed, who cannot, who is missing and who was not reached, each as its own group, as notice shows them.
