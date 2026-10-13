import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';

export type ConnectStep = { title: string; body: string };

export function AdsConnectGuide({ steps }: { steps: ConnectStep[] }) {
  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-base">How to connect</CardTitle>
      </CardHeader>
      <CardContent className={ORDER_SECTION_BODY_CLASS}>
        <ol className="grid gap-3">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{step.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export const META_CONNECT_STEPS: ConnectStep[] = [
  {
    title: 'Copy the ad account id',
    body: 'Open business.facebook.com → Settings → Accounts → Ad accounts. Copy the number under the account name. Do not include act_. One id per line if you have more than one account.',
  },
  {
    title: 'Create a Business app',
    body: 'Go to developers.facebook.com → Create app → Business. Add that app to the same Business Manager that owns the ad account.',
  },
  {
    title: 'Generate a system user token',
    body: 'Business settings → Users → System users. Create a system user if you do not have one, and give it access to the ad account. Generate a token with the ads_read permission and set the expiry to Never. A short token stops sync when it expires. The CRM does not refresh Meta tokens.',
  },
  {
    title: 'Paste it here',
    body: 'Turn On, paste the ad account ids and the token, then Save and Test connection. The token is stored encrypted and is never shown again.',
  },
  {
    title: 'Set the dollar rate',
    body: 'Meta stores spend in US dollars. On the Meta Ads page set $1 to your taka rate, then use the ৳ toggle when you want amounts in taka. Real sales order amounts stay in taka.',
  },
  {
    title: 'Pixel is optional',
    body: 'Events Manager → Pixel ID, plus a Conversions API token, only if you send purchases back to Meta. Campaign reports work without them.',
  },
];

export const TIKTOK_CONNECT_STEPS: ConnectStep[] = [
  {
    title: 'Copy the advertiser id',
    body: 'Open ads.tiktok.com and select the ad account. The long number under the account name is the advertiser id. Put one id on each line.',
  },
  {
    title: 'Create a developer app',
    body: 'Open business-api.tiktok.com/portal with the same TikTok for Business user. Create an app and add Marketing API. Permissions: Reporting, ad account info, and read access for campaigns, ad groups and ads. You do not need permission to create ads or change budgets.',
  },
  {
    title: 'Advertiser redirect URL',
    body: 'TikTok requires this field when you create the app. It is the page TikTok would open after someone clicks Allow. This CRM does not use that redirect, because you paste the token by hand. Put your public company website, starting with https. localhost is not accepted.',
  },
  {
    title: 'Wait until the app is approved',
    body: 'A new app stays Pending. App ID and Secret stay blank until TikTok approves it. That is often 2–3 business days, and sometimes 1–2 weeks. Leave the Online switch off. You cannot generate a token while the status is Pending.',
  },
  {
    title: 'Generate a long-lived access token',
    body: 'After approval, open the app, authorize the advertiser, and generate a long-lived access token. A 24-hour token stops sync the next day. This CRM does not refresh TikTok tokens. App ID and Secret are not pasted here.',
  },
  {
    title: 'Match the account currency',
    body: 'Look at the currency in TikTok Ads Manager. Choose US dollar or Taka here to match it. US dollar uses the Marketing $1 rate. Taka is already in taka and is not converted again.',
  },
  {
    title: 'Paste it here',
    body: 'Turn On, paste the advertiser ids and the token, Save, then Test connection. The test should show the advertiser name. Then open TikTok Ads and use Sync.',
  },
];

export const GOOGLE_CONNECT_STEPS: ConnectStep[] = [
  {
    title: 'Copy the customer id',
    body: 'Open ads.google.com. The 10-digit number at the top of the account (for example 123-456-7890) is the customer id. You can paste it with or without dashes. One customer per line.',
  },
  {
    title: 'Create an OAuth client',
    body: 'In console.cloud.google.com create a project, enable the Google Ads API, set up the OAuth consent screen, then create an OAuth client ID (Web application is fine). Copy the Client ID and Client secret.',
  },
  {
    title: 'Create a refresh token',
    body: 'Open developers.google.com/oauthplayground. Click the gear icon and turn on Use your own OAuth credentials, then paste the client id and secret. Enter the scope https://www.googleapis.com/auth/adwords, authorize with the Google user that can open this ads account, exchange the code, and copy the refresh token. Access tokens expire in about an hour. The CRM uses the refresh token to get a new one on each sync.',
  },
  {
    title: 'Copy the developer token',
    body: 'In Google Ads open Admin (or Tools) → API Center and copy the developer token. A test token only works on a Google test account. A live account needs Basic access, which Google reviews separately. Until that is approved, sync of a real account is rejected.',
  },
  {
    title: 'Manager account, if you use one',
    body: 'If this customer sits under a manager account (MCC), paste that manager id in Login customer id, digits only. Leave it empty when you sign in to the ads account directly.',
  },
  {
    title: 'Match the account currency',
    body: 'The currency must match Google Ads. US dollar uses the Marketing $1 rate. Taka is already in taka and is not converted again. Test connection stops if the currency does not match. Purchases in the table are Google conversions.',
  },
  {
    title: 'Paste it here',
    body: 'Turn On, fill the customer id, OAuth client, developer token and refresh token, Save, then Test connection. Then open Google Ads and use Sync.',
  },
];
