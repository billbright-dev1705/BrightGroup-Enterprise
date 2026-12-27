# Elloling workspace email and invoices

The release leaves app email disabled. Supabase Auth continues to handle verification and recovery independently. No WhatsApp setup is needed.

## Before rollout

1. Apply `supabase/migrations/202612260002_elloling_delivery.sql` after managed accounts, retail counter and Desk in a separate staging project. Test with artificial orders. Do not use production data or provider credentials there.
2. Check a completed sale in Bright Billing under Orders → Receipt → Download invoice. The HTML copy can be printed or saved as PDF. The employee counter restricts this copy to the cashier. Refund events, test merchants and historical sales do not generate new copies.
3. Set a new random production-only Vercel `CRON_SECRET` of at least 32 characters. This is required even with sending off. The daily job at 02:00 UTC purges expired copies. Downloads stop at 1,080 hours even between sweeps. This does not delete the sales ledger, reports, previously downloaded files or email already received.
4. Confirm the cron returns 204 and monitor failed runs. Apply the migration before releasing the app. Rolling back the app will not remove database triggers or restore expired copies.

## When sending is approved

Use production-only secrets, never frontend variables. Choose exactly one provider.

| Variable | Gmail | Resend |
|---|---|---|
| ELLOLING_MAIL_PROVIDER | gmail | resend |
| ELLOLING_MAIL_FROM | Gmail mailbox address | Address on the verified sending domain |
| ELLOLING_GMAIL_APP_PASSWORD | Dedicated app password | Leave unset |
| ELLOLING_RESEND_KEY | Leave unset | Sending key restricted to that domain |
| ELLOLING_MAIL_SINCE | UTC activation time in ISO format with Z | Same |

Redeploy with an explicit activation timestamp to prevent historical invoice sends. Leave the provider unset to disable delivery. After a pause, set a new activation time to skip sales made while paused. Keep the cron secret active. Welcome messages are recorded once per verified identity per product, starting with the first eligible session after enabling. A login name, saved setup name or staff name personalizes the welcome. Accounts without names receive a neutral greeting.

Completed sales generate an itemized email for the verified signed-in account only. Never take a recipient from checkout. The tax, discounts and totals come from the saved sale. The stored copy excludes customer contact details, payment details, profit, staff notes and gift card codes.

## Delivery operations

A database claim protects each send against concurrent requests. Provider acceptance sets the record to sent. It does not prove inbox delivery. Confirmed temporary refusals can retry up to four total attempts. Check the daily job for backlog. The sweep processes at most 50 pending messages within its time budget.

Review ambiguous responses, abandoned sends and permanent failures before any manual retry. Check provider history first to avoid duplicate messages. Do not paste recipient data or message contents into logs. In the Supabase SQL editor, use this aggregate check with an authorized administrator account.

```sql
select product, sale is null as welcome, state, count(*)
from billingsys.delivery
group by product, sale is null, state;
```
