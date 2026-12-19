/* What each plan includes: shown on the pricing page (site/build.js) and in the shop's Plan & billing.
   The limits themselves are enforced by PLANS in app.js; prices live in the database (admin → Plan prices). Keep the three in step. */
const PLAN_INFO=[
  {key:'starter',name:'Starter',sub:'For one small shop',feat:['1 loyalty card, any of the 7 types','Unlimited customers','Stamps by visit or by amount spent, in your currency','The counter: phone number or card QR','Posters, referrals, Google review button','Google Wallet pass for customers','1 staff login']},
  {key:'growth',name:'Growth',sub:'For shops that want regulars back',hot:1,feat:['Everything in Starter','Messages to customers\' phones: 2 a week','Automatic messages: welcome, we miss you, almost there, reward waiting, birthday','Edit your message templates','5 staff logins','Apple Wallet pass (coming soon)','Help setting up your card']},
  {key:'premium',name:'Premium',sub:'For busy shops with a team',feat:['Everything in Growth','Messages to customers\' phones: 4 a week','15 staff logins','Priority email support']}];
const PLAN_CMP=[['Loyalty cards','1','1','1'],['Customers','Unlimited','Unlimited','Unlimited'],['All 7 card types','Yes','Yes','Yes'],['Counter, posters, referrals','Yes','Yes','Yes'],
  ['Google Wallet pass','Yes','Yes','Yes'],['Apple Wallet pass','No','Soon','Soon'],['Staff logins','1','5','15'],['Messages to customers a week','No','2','4'],['Automatic messages','No','Yes','Yes'],['Stamps by amount spent','Yes','Yes','Yes'],['Priority support','No','No','Yes']];
const TRIAL_DAYS=21; // new shops get Starter free for this long, then pick a plan (app.js locks the dashboard until they do)
// a converted price rounded up to a round number: 1 significant digit (2768 → 3000), 2 when it starts with 1 (110.2 → 120)
const roundUp=x=>{const p=10**(Math.floor(Math.log10(x))-1);return Math.max(1,Math.ceil(x/p-1e-9)*p)}; // round up to 2 significant digits: 21.3→22, 2512→2600
if(typeof module!=='undefined')module.exports={PLAN_INFO,PLAN_CMP,TRIAL_DAYS,roundUp};
