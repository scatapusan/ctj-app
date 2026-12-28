import type { Metadata } from "next"
import { PublicShell } from "@/components/public/shell"

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What the CTJCC Marikina youth app keeps about you, who can see it, and how to have it changed or deleted.",
}

const EMAIL = "samcataps@gmail.com"

const Contact = () => (
  <a href={`mailto:${EMAIL}`} className="link [overflow-wrap:anywhere]">
    {EMAIL}
  </a>
)

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "who",
    title: "Who runs this app",
    body: (
      <>
        <p>
          Come To Jesus Community Church of Marikina (CTJCC Marikina), for its Youth and Young Adults ministry. Church volunteers use it to
          know who came to our events, to look after the people who did, and to help them follow Jesus together.
        </p>
        <p>
          We ask for your consent when you fill in our form for the first time, and when you sign up for a retreat. If you were on our list
          before this app, or a leader added you at the door or at a Lifeline, you may not have been asked yet. You can say no at any time. Email{" "}
          <Contact />.
        </p>
      </>
    ),
  },
  {
    id: "what",
    title: "What we keep about you",
    body: (
      <>
        <h3>When you check in for the first time</h3>
        <p>
          Your first and last name, nickname, birthday, cellphone number, email and who invited you. If you&apos;re under 18, also a parent or
          guardian&apos;s name and number, to call in an emergency. The form marks what you can leave out. If a leader adds you at the
          door or at a Lifeline, your name is enough. After that we record each event you come to, and the time you came in.
        </p>
        <p>
          If you tap &ldquo;I&apos;m coming&rdquo; for an event, leaders see that you plan to come. If you tap that you can&apos;t make it after
          all, that&apos;s deleted. If you just don&apos;t come, it stays in our database, but nobody sees it anymore once the event is over.
        </p>
        <h3>When you sign up for a retreat</h3>
        <p>
          Your birthday and whether you&apos;re joining as Youth, YA / Singles or Core. If you&apos;re new, also your name, email and cellphone
          number, and your address if you want to give it. If you&apos;re under 18 on the day, a parent or guardian&apos;s name and number.
        </p>
        <p>
          YA / Singles also send a baby or childhood photo. It&apos;s for a guessing game, so other people at the retreat will see it. Core
          leaders can send one too if they want to play. Pick one you&apos;re happy for others to see.
        </p>
        <h3>On your own page</h3>
        <p>
          Only your name is required there. You can add a photo, gender, occupation, address, Facebook, your parents&apos; names, an emergency
          contact and your ministry. You can also write who disciples you and who leads your Lifeline, so a leader can connect you. You&apos;ll
          also see the seminars and baptism that leaders have recorded for you.
        </p>
        <h3>When someone walks with you</h3>
        <p>
          Leaders record who disciples whom, and who is in which Lifeline. When you meet, whoever leads can record the day, who was there and
          what you read from the Bible. Leaders can also note the day they last talked with you, called you or wrote to you, so that nobody is
          forgotten, and who they hope to disciple.
        </p>
        <p>
          <strong>What you talked about isn&apos;t recorded.</strong> There is nowhere in the app to write it, and that&apos;s on purpose.
        </p>
        <h3>When you read on your own</h3>
        <p>
          Nothing. You don&apos;t have to say who you are to open the Bible, a lesson or a reading plan. The days you tick and the place where
          you stopped stay on your phone. We don&apos;t get them, and no leader can see them.
        </p>
        <h3>When you ask for prayer</h3>
        <p>
          The words, the day, and whether they&apos;re for everyone or only for the leaders. <strong>Nobody can find out who wrote them</strong>: not
          the leaders, not an admin, and not us. We don&apos;t keep a name, an email, the address of your phone or the time. Your words are sent
          without the cookie that remembers you, so the app isn&apos;t told whose phone it is. Please leave out other people&apos;s names too.
        </p>
        <p>
          When someone taps &ldquo;I prayed&rdquo;, we count it, and only the phone that wrote the prayer sees how many did. If your words sound as if
          you need help today, the page shows who you can call, and leaders read yours first. The app itself decides that, by the words in it. It
          asks nobody else, it can be wrong, and it still doesn&apos;t know who you are. If you leave a number in one like that, only the leaders see
          it, and one of them may call or message you.
        </p>
        <p>
          So that nobody can send hundreds, the app counts how many came from one phone and one internet address that day. It only keeps that count
          in its head. It&apos;s never written down, and it&apos;s gone by midnight.
        </p>
      </>
    ),
  },
  {
    id: "why",
    title: "What we use it for",
    body: (
      <ul>
        <li>To know who is at an event, and who to call if something happens.</li>
        <li>
          To say hello. Leaders see who was new, whose birthday is coming up and who we haven&apos;t seen for a while, and note who has
          reached out to them.
        </li>
        <li>To make sure that whoever wants a discipler or a Lifeline finds one, and to know what you could read together next.</li>
        <li>To plan retreats and seminars.</li>
        <li>
          Your birthday also decides two things: whether you&apos;re in Youth (12 to 22) or Young Adults (23 and up), and whether you&apos;re a
          minor. If we don&apos;t have your birthday, we treat you as a minor when contacting you.
        </li>
      </ul>
    ),
  },
  {
    id: "see",
    title: "Who can see it",
    body: (
      <>
        <p>
          <strong>All our core leaders and admins</strong>, not only your own leader. Once signed in, they can see names, photos, who is
          Youth or YA, birthdays that are coming up, seminars, who came to which event, who disciples whom, who is in which Lifeline, when
          they met and what they read, and when a leader last talked with someone. To open someone&apos;s profile, phone numbers, address or retreat answers, or to download a list of them,
          they need to have typed their PIN, or a code sent to their email, within the last 12 hours.
        </p>
        <p>
          <strong>Admins</strong> can also give or remove leader access, reset PINs and delete records.
        </p>
        <p>
          <strong>Whoever disciples you or leads your Lifeline</strong>, even if they aren&apos;t a core leader. With their own PIN, they see
          your first name and the first letter of your last name, when you talked or met, what you read, and a lesson to read next. They don&apos;t see
          your number, your birthday or anything else on your page.
        </p>
        <p>
          <strong>The others in your Lifeline</strong>, with their own PIN. They see your first name. If you lead it, or if two of you have the
          same first name, they also see the first letter of your last name.
        </p>
        <p>
          <strong>You</strong>, with your own PIN.
        </p>
        <p>
          <strong>Anyone who opens the Pray page</strong> sees the prayers that are for everyone, once a leader has read them. The ones that are only
          for the leaders are seen by core leaders and admins, after they&apos;ve typed their PIN. A leader who takes a name out of a prayer, or keeps
          one off the page, tells the phone that wrote it.
        </p>
        <p>
          <strong>Someone who types your email or cellphone number</strong> sees your first name and the first letter of your last name. For an
          event that&apos;s on or coming up, they also see whether you&apos;re signed up or checked in, when you came in, and your group (Youth,
          YA or Core). For a retreat, they see whether we have a childhood photo and a guardian&apos;s number for you, but never the photo or
          the number. A parent&apos;s number finds their children the same way. Nobody gets your address, your birthday or your number like this.
        </p>
        <p>We don&apos;t sell your details or give them to advertisers.</p>
      </>
    ),
  },
  {
    id: "minors",
    title: "If you're under 18",
    body: (
      <>
        <p>
          Ask your parent or guardian first. When you sign up, the form asks you to confirm that they know and agree. We can&apos;t check that
          through the app, so parents, please message us if something here is news to you.
        </p>
        <p>
          When a leader uses the app to message someone under 18, it gives them the parent or guardian&apos;s number, not the young
          person&apos;s. If we don&apos;t have one, it tells the leader to ask in person. If you gave us your own number, leaders can still see it
          on your profile.
        </p>
        <p>
          If someone disciples you, your parent or guardian should know who it is, and the two of you should meet where other people are around.
          The app reminds your discipler of both. Parents, you can always ask us who disciples your child.
        </p>
        <p>
          Parents and guardians can ask to see what we have about their child, correct it, or have it deleted. Email <Contact />.
        </p>
      </>
    ),
  },
  {
    id: "where",
    title: "Where it's kept",
    body: (
      <>
        <ul>
          <li>
            <strong>Supabase</strong> holds our database and photos.
          </li>
          <li>
            <strong>Google Sheets</strong> holds a copy for church records: your profile details, including your parents and your
            emergency contact, who disciples you, whom you disciple, who is in the Lifeline you lead and who leads yours, and the events you came
            to. It doesn&apos;t include PINs, photos, what you answered for a retreat, when you met or talked with anyone, or who a leader hopes to disciple.
          </li>
          <li>
            <strong>Gmail</strong>, also from Google, sends the code when a leader signs in with one. Nothing is in it but the code, and it only
            goes to the leader&apos;s own email.
          </li>
          <li>
            <strong>Vercel</strong> runs the app, so what you send passes through it. Like the host of any website, it can note for a short time that a
            phone opened a page, and what somebody looked for in the Bible. What you wrote on the Pray page isn&apos;t in those notes, and neither is
            something you type in the Bible&apos;s search that sounds like it&apos;s about you. Every phone that opens it sends us something now and then, also
            when nobody writes, so that the notes don&apos;t show who did.
          </li>
        </ul>
        <p>
          These companies have their own privacy policies. So does <strong>YouVersion</strong>: tap a Bible with an arrow, like the NIV or the
          Magandang Balita, and it opens on their website. When one of those opens inside the app, it&apos;s our server that asks its publisher for the
          chapter. They see which chapter, and not who&apos;s reading it.
        </p>
        <p>
          Leaders can also download an event&apos;s list, and a retreat&apos;s childhood photos, to prepare for it, and one person&apos;s record, for
          when they or a parent ask for a copy. Once a file is downloaded, the app can&apos;t control or delete that copy.
        </p>
      </>
    ),
  },
  {
    id: "photos",
    title: "Photos",
    body: (
      <ul>
        <li>
          The photos you add are in private storage. There is no public page or link for them. Did you add yours in our old app, before this one? It
          may still be with <strong>Bubble</strong>, the company that ran it, until we&apos;ve moved it here. Ask us, and we&apos;ll do yours first.
        </li>
        <li>
          When a leader opens one, the app makes a link that stops working within an hour. Links inside a downloaded retreat list work for 7
          days.
        </li>
        <li>
          Your phone makes the photo smaller before sending it, which also removes hidden details like where it was taken. If your phone
          can&apos;t do that, the photo is sent as it is.
        </li>
        <li>Replace or remove your profile photo, and the old one is deleted from our storage.</li>
        <li>Admins can delete all of a retreat&apos;s childhood photos once the game is over. You can ask us to delete yours any time.</li>
      </ul>
    ),
  },
  {
    id: "cookies",
    title: "Cookies, and what stays on your phone",
    body: (
      <>
        <ul>
          <li>
            <strong>For leaders:</strong> one cookie keeps them signed in. Another remembers that they&apos;ve signed in there before, so that
            nobody can lock them out by trying PINs. If they sign in with a code, two more remember for ten minutes that it was sent. When there&apos;s no signal at the door, the check-ins they tap wait on
            their phone until it&apos;s back. A lesson they&apos;re still writing is kept there too.
          </li>
          <li>
            <strong>For everyone else:</strong> one cookie remembers you on this phone. Next time you check in with one tap, and My page only
            asks for your PIN. It&apos;s only there if you said yes, and it can&apos;t open your page without your PIN. To undo it, tap
            &ldquo;Forget me on this phone&rdquo; on the check-in page or on My page, or clear your browser&apos;s cookies. If you check in hours
            before an event starts, another one remembers that for a day, so that only this phone can take it back.
          </li>
          <li>
            <strong>Half-finished forms:</strong> what you typed stays in that browser tab, so you don&apos;t lose it on a weak signal. It goes
            when you send the form or close the tab.
          </li>
          <li>
            <strong>When you read:</strong> the days you ticked in a reading plan, the last chapter you opened, which Bible you read in, whether your lessons are in Tagalog, how big
            you like the letters, and copies of the pages you read, so that they open without signal. If you ask for it, the whole Bible too. They stay in this browser until
            you clear its data, and nobody else sees them. Your own page and the leaders&apos; pages are never kept like that.
          </li>
          <li>
            <strong>When you look for something in the Bible:</strong> the words are in your browser&apos;s history, like on any website. If they
            sound like they&apos;re about you, we leave them out of it. A cookie has them for five minutes, so that the page can open.
          </li>
          <li>
            <strong>How it looks:</strong> if you picked a look, or light or dark, a cookie remembers that for a little over a year.
          </li>
          <li>
            <strong>The app:</strong> your phone remembers the first day you came here, so that we only offer the app to people who come back. If
            you&apos;d rather not have it, a cookie remembers that for half a year.
          </li>
          <li>
            <strong>When you ask for prayer:</strong> a key to each one you wrote, so you can add an update or take it down, and which ones you&apos;ve
            prayed for. Whoever uses this phone can open them under &ldquo;Yours&rdquo;. If you don&apos;t want that, uncheck &ldquo;Remember it on
            this phone&rdquo; before you send, or tap &ldquo;Forget them on this phone&rdquo;.
          </li>
        </ul>
        <p>Nothing here is for ads, and we don&apos;t use tracking or analytics.</p>
      </>
    ),
  },
  {
    id: "safe",
    title: "How we protect it",
    body: (
      <ul>
        <li>Your page opens only with your PIN. Too many wrong tries and it stops accepting any for a while.</li>
        <li>Your page locks itself if it&apos;s left alone for a while. The old starter PIN, 1234, no longer opens anything.</li>
        <li>When someone stops being a leader, their access ends right away.</li>
        <li>
          The app logs when a leader downloads an event&apos;s list or photos, or somebody&apos;s record, copies everything to the Google Sheet, changes who has access,
          resets a PIN, chooses a new one with a code, changes an email, or deletes a person, an event, a sign-up, a lesson, a prayer or a retreat&apos;s photos. Admins can read that log.
        </li>
      </ul>
    ),
  },
  {
    id: "delete",
    title: "How long we keep it, and how to have it deleted",
    body: (
      <>
        <p>
          We keep your details until you ask us to delete them, or until the ministry no longer needs them. They aren&apos;t deleted on a timer.
          Prayers are: 30 days after the last word about one, it&apos;s gone. You can take yours down before that, from the phone you wrote it on.
          If that phone has forgotten it, show a leader which one it is, and they can delete it.
        </p>
        <p>
          To have everything deleted, email <Contact />. An admin will delete your profile, attendance, retreat answers and photos from the
          app, who you walked with and when you met or talked, and your rows in the Google Sheet. Google keeps earlier versions of that sheet, which only
          the people who can edit it can open.
        </p>
        <p>
          A list that a leader has downloaded is a separate copy, and the app can&apos;t reach it. Tell us, and we&apos;ll ask the leaders to
          delete those too.
        </p>
        <p>
          If you were a leader, the log of what leaders did keeps your email beside what you downloaded, changed or deleted. It&apos;s there to protect
          the people whose details those were.
        </p>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Under the Data Privacy Act of 2012 (Republic Act No. 10173), you can:</p>
        <ul>
          <li>know what we have about you and how we use it, and get a copy;</li>
          <li>have mistakes corrected, or fix most of them yourself on your own page;</li>
          <li>object, or take back your consent at any time;</li>
          <li>have your details blocked or deleted;</li>
          <li>
            complain to the National Privacy Commission at{" "}
            <a href="https://privacy.gov.ph" target="_blank" rel="noopener noreferrer" className="link">
              privacy.gov.ph
            </a>
            , and claim damages if misuse of your details harmed you.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    body: (
      <>
        <p>
          For any question or request about your details, or your child&apos;s:
          <br />
          <strong>CTJCC Marikina Church Admin</strong>
          <br />
          <Contact />
        </p>
        <p>If we change what we collect or who can see it, we&apos;ll update this page and the date at the top.</p>
      </>
    ),
  },
]

export default function PrivacyPage() {
  return (
    <PublicShell wide>
      <h1 className="title-xl pt-3">Privacy policy</h1>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">Last updated: December 26, 2026</p>

      <div className="mt-6 lg:grid lg:grid-cols-[15rem_minmax(0,40rem)] lg:gap-16">
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-8 space-y-0.5 text-[0.9375rem] font-bold">
            {SECTIONS.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`} className="block py-1.5 leading-snug underline-offset-4 hover:underline">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <section className="panel bg-secondary px-5 pb-5 pt-4">
            <h2 className="title-lg">The short version</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[1.0625rem] leading-snug [text-wrap:pretty] marker:text-foreground">
              <li>We keep your name, birthday, how to reach you, which events you came to, and who walks with you.</li>
              <li>All our core leaders and admins can see it. The public can&apos;t.</li>
              <li>What you read in the Bible on your own stays on your phone. What you talk about with your discipler isn&apos;t kept at all.</li>
              <li>What you write on the Pray page has no name on it, and nobody can find out that it was you.</li>
              <li>If you&apos;re under 18, the app points leaders to your parent or guardian, not to you.</li>
              <li>We don&apos;t sell it, and there are no ads or tracking.</li>
              <li>
                You can ask us to show, fix or delete everything. Email <Contact />.
              </li>
            </ul>
          </section>

          {SECTIONS.map(({ id, title, body }) => (
            <section key={id} id={id} className="scroll-mt-6 pt-9">
              <h2 className="title-lg">{title}</h2>
              <div className="mt-2 space-y-3 text-[1.0625rem] leading-relaxed [text-wrap:pretty] [&_h3]:pt-2 [&_h3]:font-extrabold [&_strong]:font-extrabold [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
                {body}
              </div>
            </section>
          ))}
        </div>
      </div>
    </PublicShell>
  )
}
