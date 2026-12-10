/* What each plan includes: shown on the pricing page (site/build.js) and in the shop's Plan & billing.
   The limits themselves are enforced by PLANS in app.js; prices live in the database (admin → Plan prices). Keep the three in step. */
const PLAN_INFO=[
  {key:'starter',name:'Starter',sub:'For one small shop',feat:['1 loyalty card, any of the 7 types','Unlimited customers','The counter: phone number or card QR','Posters, referrals, Google review button','Google Wallet pass for customers','1 staff login']},
  {key:'growth',name:'Growth',sub:'For shops that want regulars back',hot:1,feat:['Everything in Starter','Notifications to customers: 2 a week','5 staff logins','Help setting up your card on WhatsApp']},
  {key:'premium',name:'Premium',sub:'For busy shops with a team',feat:['Everything in Growth','Notifications: 4 a week','15 staff logins','Priority WhatsApp support']}];
const PLAN_CMP=[['Loyalty cards','1','1','1'],['Customers','Unlimited','Unlimited','Unlimited'],['All 7 card types','Yes','Yes','Yes'],['Counter, posters, referrals','Yes','Yes','Yes'],
  ['Google Wallet pass','Yes','Yes','Yes'],['Staff logins','1','5','15'],['Notifications a week','No','2','4'],['Priority support','No','No','Yes']];
const TRIAL_DAYS=7;
if(typeof module!=='undefined')module.exports={PLAN_INFO,PLAN_CMP,TRIAL_DAYS};
