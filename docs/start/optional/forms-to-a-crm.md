# Forms to a CRM
<!-- step: optional -->

Your contact forms are rebuilt on the new site, and every message is emailed to you through Resend. That
part is standard. This extra also copies each message into a CRM, the system where you keep track of
leads and customers: HubSpot, monday.com, or an automation tool such as Zapier, Make or n8n.

**Time:** a few minutes in the interview, plus creating a key and finding a few IDs in your CRM · **Cost:** nothing extra from wp2next; your CRM plan applies (below) · **You need:** an existing HubSpot or monday.com account, or an automation tool, and admin access to it

## When you'd want it

- Your team works leads in HubSpot or on a monday.com board, and typing each one in by hand is a chore.
- You already run an automation (Zapier, Make, n8n) that should receive each message.

**Keep the email too.** The email is the safety net. If the CRM has a bad day, the lead still arrives in
your inbox, and the visitor still sees "thank you". CRM-only works, but then a CRM failure means the
visitor has to try again, and wp2next will warn you.

## What it costs

wp2next never creates a CRM account. It uses the one you already have. Things to know (checked 2026-12):

- **HubSpot:** a form message recorded as a HubSpot *form submission* makes that person a marketing
  contact, which counts toward HubSpot's marketing-contact billing. Recording it as a plain *CRM
  contact* doesn't. You choose per form ([HubSpot](https://knowledge.hubspot.com/records/default-marketing-statuses-for-created-contacts)).
  Which HubSpot plans include the service key wp2next uses isn't stated on the pages we checked.
- **monday.com:** free accounts get 200 API calls a day, paid plans 1,000 or more; each form message
  uses two ([rate limits](https://developer.monday.com/api-reference/docs/rate-limits)). Which monday
  CRM seats include API access isn't confirmed.
- **Webhook:** whatever your automation tool charges.

## Do this

1. In `init` (step 5), or for this site in `migrate` (step 6), wp2next asks: **"Where should website
   form submissions go? Pick all that apply."** Keep **Email via Resend** ticked and add HubSpot,
   monday.com or Webhook.
2. Create the key or address in your CRM. The business that owns the site should own this account.
   - **HubSpot:** create a **service key** named after the website, with the `forms` and
     `crm.objects.contacts.write` scopes. For newsletter sign-ups (and contact forms you want as
     marketing contacts), also create a HubSpot form with the same fields and copy its ID.
   - **monday.com:** create a dedicated member, for example "Website", with access to the leads board
     only, and copy that member's API token. If the token belongs to a person who later leaves, leads
     stop reaching monday.com.
   - **Webhook:** create a "catch hook" in your automation tool and copy its address.
3. When wp2next asks, paste the key, token or webhook address at the **hidden prompt**. Never paste it
   into the chat. Form IDs and board IDs aren't secret; just tell wp2next.
4. For monday.com, tell wp2next which group new leads go to and which columns hold email, phone, topic
   and message. wp2next can list them for you.

Step-by-step screens for each service are in [the forms guide](../../guides/forms-and-crm.md).

## You'll know it worked when

- A test message arrives in your inbox **and** appears in HubSpot, on your monday.com board, or in
  your automation tool.
- `doctor`, run inside the project, says the form keys are stored (it shows names only, never values).

## If something goes wrong

- The email arrives but the CRM copy doesn't: the visitor still saw "thank you", and the failure is in
  the site's logs. Check the key and its permissions. See
  [the forms guide](../../guides/forms-and-crm.md#if-something-goes-wrong).
- See [If it stops](../if-it-stops.md) and [troubleshooting](../../guides/troubleshooting.md).

**Next:** back to [Optional extras](README.md)
