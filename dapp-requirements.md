# Dapp Spec

## Objetive

Facilitat recurrent payments on bch network. It's a patreon like permitionless way to support creators/projects

## Presentation

- Website with Idea's Overview and main features (Launch Dapp button on Navbar)
- Dapp with home page with cover, title, short caching description. Project Stats (Post MVP) and Invitation to join with register button. Login button in navbar. Learn More Link in Navbar (Link to website)

## Supportee Benefits

- Allow predictable income for bch projects/creators
- Allows to recieve support from anywhere in the world. No international extra costs
- Doesn't have Huge payment method fee
- Doesn't have huge platform fee
- No automatic taxation
- Non custodial
- Automatic. Inmediate. When period ends, you get paid directly to your wallet (thanks to tx server)
- Sensible defaults but with full flexibility

## Suporter Benefit

- Let's you periodically support your favourite projects/creators
- Support suportee from other countries, no extra cost
- Because of less platform fee and payment method fee, more of your money gets to supportee. You can support more, cheaper.
- Sub cost doesn't increase with price changes

## Ecosystem Actors suggestions

- Focus on UX, friction = less subs
- Automatic pulls is a must
- Fund with large ammounts
- supporter can add funds
- Allow Withdraw
- Allow Cancel
- Hide Technical Details
- Include List of subs
- supportee can see, total amount per period
- supportee offers one click plans to supporters
- Allow custom donation
- Stats and info on Payments
- Supportee Dashboard:
  - List and Configure sub plans
  - Set where to get paid
  - Keep track of ampunts of subs in each level/tier
  - Graph of earnings
- Ability for supporters to leave messages. OP_RETURN? off-chain **Nice to have**
- Supporters can get Credits for their donations
- FundMe integration
  - Sub payuts got to active campaign
  - Offer Campaign contributors to sub

## Requirements

### MPV Requirements

- As a supportee, I want set a title, cover, description of my chanel.
- As a suportee, I want to offer diferent sub plans (preconfigured sub) with asociated benefits
- As a supperter, I want to create a sub from existing options)
- As a supportee, I want to set, title, cover, description, benefits, amount and period of a plan
- As a supportee, I want to be able to upload this type of content to my chanel:
  - Images
  - Videos
  - Links
  - PDFs
  - Audious
- As a supporter, I want to be hable to link content to a plan
- As a user (supporter or sopportee), I want to consent amount, period, tokenCat/Oracle changes to my sub, before they happen
- As a supportee, I want to offer token Subs, BCH Subs, or both, as chanel payment options
- As a supporter, I want to choose between the payment options provided by supportee
- As a supportee, I want to set sub mode per chanel
- As a supporter, I want to add fund an existing sub
- As a supporter, I want the platform to prevent me from funding the contract with incorrect asset (token cat or bch)
- As a supporter, if a send the wrong asset to directly to the contract, I want to be able to reclaim it from the Dapp
- As a supporter, I want to know state of my sub
- As a supporter, I want to reactivate a paused sub
- As a supporter, I want to cancel a sub
- As a supportee, I want to cancel a sub
- As a judge, I want to experiment both roles
- As a judge, I want to interact with existing chanels and plans (populate dapp with mock data or contact creators to see if they want to try platform)
- As a user, I want to see all my subs
- As a supporter, I want to see how many future periods balance can pay
- As a supportee, I want to delete sub plans

### MPV Strech Requirements

- As a user, I want to recive and NFT recive with my sub data
- As a user, I want to be able to create an NFT account (wizard connect, username, tx, get NFT account)
- As a user, I want to login with my NFT account 
- As a supportee, I want to set different levels for a chanel
- As a supportee, I want to set Title and Description of a level
- As a supportee, I want to offer different plans (different benefits), for the same level
- As a supportee, I want to offer different amount/period options for same sub plan.
- As a supportee, I want to chose whether to mantain proportion amount/period, or set custom one (for different period options of same sub plan)
- As a supporter, I want to choose between the amount/period options provided by supportee for a given sub plan/level
- As a supportee, I want to have a list of benefits I can chose from (when creating a sub level/plan) per chanel
- As a supporter, if the benefits of my sub plan/level change, I want to be notified to decide whether i want to maintain my sub or not
- As a supporter, I don't want the benefits of my plan change for the current period (already payed or scrowed for)
- As a supportee, I want to filter my subs, by chanel, state active/paused, level, plan, period, amount, etc.
- As a supporter, I want to  to see my subs and filter them
- As a supportee, I want to set a list of amount/period options of a plan
- As a supportee, I want to be able to link content to a level
- As a user, I want to recive in app notifications
- As a supporter, I want to create a sub for an unregisterd supportee and manage it from the dapp (sub to a pkh (sub to a donating address)). No benefits obtained in exchange
- As a supportee, I want to show/hide sub plans
- As a supporter, I want to leave a message to the supportee
- As a supporter, I want to see/hide my username in the chanel of the supportee (level/tier organized)

### Post MVP Requirements

- As a supportee, I want to leave messages to supporters in my chanel, specific level or plan
- As a user, I want to modify my NFT user username
- As a user, I want to recive email, telegram or whatsapp notifications
- As a supporter, I want to set balance buffer and low funds policies for my user
- As a supportee, I want to set an autocancel inactive subs policy
- As a supportee, I want to be able to replicate benefits from inferior sub level/plans (when creating new sub level/plan)
- As a supporter, I want to set shared benefits for all plans inside a level.
- As a supportee, I want to have a template of benefit list i can replicate (selection or total) in a chanel
- As a suppportee, I want to be able to group and order benefits.
- As a supportee, I want to add a group of benefits to a level/plan
- As a supporte, I want to add part of a group of benefits, to a level/plan
- As a supportee, I want to add benefits that aren't at my benefits list, to a sub level/plan when creating it or modifying it.
- As a supporte, I want to be able to add to Higher hirarchy list (level, chanel, global) a benefit I'm creating on an inferior hirarchy list (Plan, Level, Chanel)
- As a suportee, I want to be able to config sub mode, per sub plan/level, globally or per chanel
- As a user, I want to sign txs for a selection of mi subs or for all of them in a single action (fund subs, pull subs, change pkh, cancel, withdraw, my sign of mutal agreement config changes (tokenCat/Oracle changes, amount/period changes))
- As a supportee, I want to have more than one chanel (One creator/organization, different projects, separate accounting)
- As a supportee, I want to see metrics and graphics of my subs.
- As a supportee, I want to export my metrics to excel
- As a supportee, I want to decide wheter i want to share my sub metrics in my chanel
- As a supportee, I want to see a history of all my subs
- As a supportee, I want to export my sub history
- As a supportee, I want to link content to a benefit
- As a user, I want to recive NFT Notifications
- Platfor Stats (Like Paryon)
  - TVL
  - Volume
  - Total Active Subs
  - Total Historic Subs
  - Total Active Chanels
  - Total Historic Chanels
  - Total Historicaly Paid
- Docs
  - User manual
  - Technical overview

## Supportee Replication Hirachy (Post MVP)

Global (User) Templates/Config **>** Chanel **>** Level **>** Plan

### Vertical Replication

Chanel can replicate from Global or start From Template. Level or plan can replicate from Chanel, Plan can Replicate from level.

### Horizontal Replication

Chanel can replicate other chanels. Level can replicate othe levels inside chanel and plan can replicate other plans inside level.

## Anything missing

- Any requirement that's missing in the MVP section? Any esential feature missing that's a given in tradfi alternatives.
- Any term we should change because it's different from standars? 
- Any requirement that shouldn't be in MVP?
- Any requirement that should be in post MVP instead of strech?
