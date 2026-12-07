// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
import React, { Suspense } from 'react';
import { Link } from 'react-router';

import changelogRaw from '../../../docs/content/changelog.md?raw';
import logoBu from '../../../img/landing/compressed/logos/bu.png';
import logoCaltech from '../../../img/landing/compressed/logos/caltech.png';
import logoCornell from '../../../img/landing/compressed/logos/cornell.png';
import logoIowa from '../../../img/landing/compressed/logos/iowa.png';
import logoPrinceton from '../../../img/landing/compressed/logos/princeton.png';
import logoUcsd from '../../../img/landing/compressed/logos/ucsd.png';
import PreAuthFooter from '../../pre-auth/PreAuthFooter';

const Testimonials = React.lazy(() => import('../newlanding/Testimonial').then((m) => ({ default: m.Testimonials })));

const REPO_URL = 'https://github.com/rutgers-lcsr/codePost';

interface Chapter {
  title: string;
  body: string;
  linkText: string;
  to: string;
  image: string;
  alt: string;
  /** The part of the screenshot to show, in the image's own pixels. The frame is 2:1, so the height follows from w. */
  crop: { imageWidth: number; x: number; y: number; w: number };
}

const chapters: Chapter[] = [
  {
    title: 'Autograding',
    body: 'Your tests run on every submission, each in its own sandbox. For Python and R, codePost reads your files, works out the packages they need and builds the environment for you.',
    linkText: 'Read the testing guide',
    to: '/docs/testing-guide',
    image: '/assets/docs/instructor_tests.png',
    alt: 'The test editor for an assignment, with a test script on the left and the parsed tests and their points on the right',
    crop: { imageWidth: 2880, x: 1150, y: 490, w: 1520 },
  },
  {
    title: 'Code review and rubrics',
    body: 'Graders take the next submission from a queue and comment on the line, in code, notebooks and PDFs. Rubric comments carry their points, so every grader marks the same way.',
    linkText: 'Read the grader guide',
    to: '/docs/grader',
    image: '/assets/docs/instructor_grading_interface.png',
    alt: 'The review screen: a student file with a rubric comment attached to one line and the grade at the top',
    crop: { imageWidth: 2880, x: 730, y: 110, w: 2150 },
  },
  {
    title: 'Quizzes',
    body: "Understanding checks that ask each student about the work they submitted. Review each student's questions before the quiz opens, and require a lockdown browser when you need one.",
    linkText: 'Read the quiz guide',
    to: '/docs/instructor-quizzes',
    image: '/assets/docs/instructor_quiz_grading_progress.png',
    alt: 'Quiz grading progress: each grader with the responses they have graded and how many remain',
    crop: { imageWidth: 2880, x: 600, y: 390, w: 2120 },
  },
  {
    title: 'AI-assisted learning',
    body: 'AI drafts comment suggestions, submission summaries and test cases for your staff, who accept, edit or dismiss each one. You choose the provider and switch each feature on or off for your course.',
    linkText: 'Read the AI guide',
    to: '/docs/ai-guide',
    image: '/assets/docs/instructor_ai_settings.png',
    alt: 'Course settings for AI features, with a provider and a switch for each feature',
    crop: { imageWidth: 2880, x: 1070, y: 1055, w: 1490 },
  },
];

const logos = [
  { src: logoBu, alt: 'Boston University' },
  { src: logoCaltech, alt: 'Caltech' },
  { src: logoPrinceton, alt: 'Princeton University' },
  { src: logoIowa, alt: 'The University of Iowa' },
  { src: logoUcsd, alt: 'UC San Diego' },
  { src: logoCornell, alt: 'Cornell University' },
];

// The three newest releases, read from the changelog itself so this list cannot fall behind it.
const releases = [...changelogRaw.matchAll(/^## (v[\d.]+) — (.+)$/gm)].slice(0, 3).map((m) => ({
  version: m[1],
  title: m[2],
}));

const Home = () => (
  <div className="home">
    <header className="home__bar">
      <nav aria-label="Primary" className="home__nav">
        <Link to="/" className="home__wordmark">
          code<b>Post</b>
        </Link>
        <Link to="/docs">Docs</Link>
        <Link to="/docs/open-source">Open source</Link>
        <Link to="/docs/changelog">Changelog</Link>
      </nav>
      <div className="home__account">
        <Link to="/signup">Request a course</Link>
        <Link to="/login" className="home__button">
          Sign in
        </Link>
      </div>
    </header>

    <main>
      <section className="home__hero">
        <h1>Collect, test, review and return programming work.</h1>
        <p>
          codePost is the feedback platform for computer science courses. Open source, hosted by your institution.
        </p>
        <div className="home__actions">
          <Link to="/login" className="home__button home__button--large">
            Sign in
          </Link>
          <Link to="/signup" className="home__more">
            Request a course
          </Link>
        </div>
      </section>

      <section className="home__chapters" aria-label="What codePost does">
        {chapters.map((c) => (
          <article key={c.title} className="home__chapter">
            <div className="home__chapterText">
              <h2>{c.title}</h2>
              <p>{c.body}</p>
              <Link to={c.to} className="home__more">
                {c.linkText}
              </Link>
            </div>
            <div className="home__shot">
              <img
                src={c.image}
                alt={c.alt}
                loading="lazy"
                style={{
                  width: `${(c.crop.imageWidth / c.crop.w) * 100}%`,
                  left: `${(-c.crop.x / c.crop.w) * 100}%`,
                  top: `${(-c.crop.y / (c.crop.w / 2)) * 100}%`,
                }}
              />
            </div>
          </article>
        ))}
      </section>

      <section className="home__band">
        <div className="home__bandInner home__split">
          <div>
            <h2>What&rsquo;s new</h2>
            <ul className="home__releases">
              {releases.map((r) => (
                <li key={r.version}>
                  <span>{r.version}</span>
                  {r.title}
                </li>
              ))}
            </ul>
            <Link to="/docs/changelog" className="home__more">
              Full changelog
            </Link>
          </div>
          <div>
            <h2>Run it yourself</h2>
            <p>
              codePost is free for educational use. Host it on your own servers and your roster and student work stay
              there.
            </p>
            <pre className="home__command">
              <code>git clone {REPO_URL}</code>
            </pre>
            <div className="home__links">
              <Link to="/docs/open-source" className="home__more">
                Self-hosting guide
              </Link>
              <a href={REPO_URL} className="home__more">
                Source on GitHub
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="home__history">
        <h2>Used in courses at</h2>
        <ul className="home__logos">
          {logos.map((l) => (
            <li key={l.alt}>
              <img src={l.src} alt={l.alt} loading="lazy" />
            </li>
          ))}
        </ul>
        <p>
          codePost began as the codepost.io service, where instructors at these programs used it and wrote the comments
          below. Rutgers now maintains it and releases it as open source.
        </p>
        <Suspense fallback={null}>
          <Testimonials />
        </Suspense>
      </section>
    </main>

    <div id="PreAuth">
      <PreAuthFooter />
    </div>
  </div>
);

export default Home;
