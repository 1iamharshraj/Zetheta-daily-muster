CREATE TABLE "policies" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"kind" text DEFAULT 'policy' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"pdf" text,
	"must_ack" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "policy_acks" (
	"policy_id" integer NOT NULL,
	"person_id" integer NOT NULL,
	"version" integer NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "policy_acks_policy_id_person_id_version_pk" PRIMARY KEY("policy_id","person_id","version")
);
--> statement-breakpoint
CREATE TABLE "reimbursements" (
	"id" serial PRIMARY KEY NOT NULL,
	"person_id" integer NOT NULL,
	"spent_on" date NOT NULL,
	"amount_paise" integer NOT NULL,
	"category" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"receipt" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"hr_note" text,
	"decided_by" integer,
	"decided_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_updated_by_people_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_acks" ADD CONSTRAINT "policy_acks_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_acks" ADD CONSTRAINT "policy_acks_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_decided_by_people_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "policies_slug_idx" ON "policies" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "reimbursements_person_idx" ON "reimbursements" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "reimbursements_status_idx" ON "reimbursements" USING btree ("status");--> statement-breakpoint
INSERT INTO "policies" ("slug", "title", "kind", "summary", "must_ack", "body") VALUES ('posh', 'Prevention of Sexual Harassment (POSH) — Policy and Procedure', 'policy', 'Zero tolerance for sexual harassment. How to raise a complaint with the Internal Committee, what happens next, and your protections.', true, $posh$## 1. Our commitment
Zetheta Algorithms Private Limited has **zero tolerance** for sexual harassment. Everyone has the right to work with dignity, free from harassment. This policy follows the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 and its Rules (the **POSH Act**). As a company, we also apply it to complaints by anyone who works with us.

## 2. Who and where it covers
- Everyone who works with us: permanent and fixed-term employees, **interns and trainees**, consultants, contract staff, and visitors.
- The **workplace** includes the office, **work from home and remote work**, client and college visits, events, work travel, transport arranged by the company, and online spaces: calls, chats, email and social media used for work.

## 3. What sexual harassment is
Any one or more of these **unwelcome** acts or behaviour, directly or by implication:
- Physical contact and advances
- A demand or request for sexual favours
- Sexually coloured remarks, jokes or messages
- Showing pornography or sexual images
- Any other unwelcome physical, verbal or non-verbal conduct of a sexual nature

It also includes, when connected with such conduct: a promise of preferential treatment, a threat of detrimental treatment, a threat about someone's present or future employment, interfering with their work or creating an intimidating, offensive or hostile environment, and humiliating treatment likely to affect their health or safety.

## 4. Internal Committee (IC)
The company has an Internal Committee to receive and inquire into complaints:
- **Presiding Officer**: [to be named by HR] (a senior woman employee)
- **Members**: [to be named by HR], [to be named by HR] (employees)
- **External member**: [to be named by HR] (from an NGO or association committed to the cause of women, or a person familiar with issues relating to sexual harassment)

At least half the members are women. Members serve for up to 3 years. Contact the Committee at: [IC email, to be added by HR]

## 5. How to raise a complaint
1. Write to any member of the Internal Committee, **within 3 months** of the incident (or of the last incident, if there was more than one). The Committee can extend this by another 3 months if there were reasons that stopped you.
2. Say what happened, when and where, who was involved, and any witnesses. Attach any messages, screenshots or other evidence you have.
3. If you can't write the complaint yourself, a Committee member will help you put it in writing.
4. If you are unable to complain because of physical or mental incapacity, death or another reason, your legal heir or another person allowed under the POSH Act can complain on your behalf.

You can also talk to any Committee member informally first, in confidence, to understand your options.

## 6. What happens next
1. **Notice**: the Committee sends a copy of the complaint to the respondent within 7 working days. The respondent replies within 10 working days.
2. **Conciliation (only if you ask for it)**: you can ask for the matter to be settled through conciliation before an inquiry. No money can be part of a settlement. If the agreed terms aren't followed, the Committee goes ahead with the inquiry.
3. **Inquiry**: both sides are heard and can present evidence and witnesses. Lawyers aren't allowed in the proceedings. The inquiry is completed **within 90 days**.
4. **Interim relief**: during the inquiry, on your written request, the Committee can recommend relief such as moving you or the respondent to another team, leave of up to 3 months for you (on top of your normal leave), or stopping the respondent from assessing your work.
5. **Report**: the Committee gives its findings and recommendations to the company **within 10 days** of finishing the inquiry. Both sides get a copy.
6. **Action**: the company acts on the recommendations **within 60 days**.

## 7. Outcomes
If the complaint is proved, action may include a written apology, a warning, a reprimand or censure, withholding of promotion or increments, counselling, community service, or **termination**. Compensation to the complainant may also be ordered and deducted from the respondent's pay.

## 8. Your protections
- **Confidentiality**: the identities of the complainant, respondent and witnesses, the complaint, the inquiry and the outcome are kept confidential. Anyone who breaks this confidentiality faces disciplinary action.
- **No retaliation**: no one may be victimised for complaining, helping someone complain, or giving evidence. Retaliation is itself misconduct.
- **Police**: you can also file a police complaint at any time. The company will help you do so if you ask.

## 9. False complaints
If the Committee finds that a complaint was made **knowing it to be false**, or that someone gave false evidence on purpose, it may recommend action against them. Being unable to prove a complaint, or not having enough evidence, is **not** a false complaint.

## 10. Appeal
Either side can appeal the Committee's recommendations or the company's action within **90 days**, as provided under the POSH Act and the applicable service rules.

## 11. What the company does
- Displays this policy and the Committee's names and contact details in the office and here in the Muster.
- Holds awareness sessions for everyone, and orientation for Committee members.
- Has every employee and intern read and acknowledge this policy.
- The Committee files its **annual report** with the company and the District Officer.

*Questions? Ask any Internal Committee member or HR.*
$posh$);
--> statement-breakpoint
INSERT INTO "policies" ("slug", "title", "kind", "summary", "must_ack", "body") VALUES ('reimbursement', 'Reimbursement Policy', 'policy', 'No overtime or other extra pay. Money you spend for work is paid back when HR approves your claim with a bill or screenshot.', false, $reimb$## 1. Pay
Salary is the full pay for your work. **There is no overtime pay or other extra pay.** The only payments on top of salary are approved reimbursements.

## 2. What you can claim
Money you spent yourself **for work**: for example travel to a client or college, work meals, internet or phone top-ups for work, office supplies, software, or courier. Ask HR first for anything large or unusual.

## 3. How to claim
1. Open **Reimbursements** in the Muster and tap **New claim**.
2. Enter the date on the bill, the amount and what it was for.
3. Attach a **photo of the bill** or a **screenshot of the payment** (a PDF is fine too).
4. Claim within 6 months of the bill date.

## 4. Approval and payment
- HR approves the claim, or rejects it with a reason. You're notified either way.
- Approved claims are paid to you, and the claim then shows as **Paid**.
- HR members don't decide their own claims; another HR person does.
$reimb$);
