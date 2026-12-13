-- Third audit CN-018: mail_outbox.html kept every sent email forever, including
-- plaintext password-reset, driver-setup and email-verification links. Those
-- tokens are stored hashed everywhere else so that a database read cannot
-- yield a usable link. The sender now clears the body on delivery; this clears
-- what was already sent. Recipient, subject, kind and timestamps are kept.
UPDATE public.mail_outbox SET html = '' WHERE status = 'sent' AND html <> '';
