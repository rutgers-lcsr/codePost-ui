# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is the instructor of a large computer science course: hundreds of students, a team of TAs who grade, weekly programming assignments. When audiences conflict, the instructor's needs win.

Graders and TAs work through submissions in the tool. Students submit work, read feedback, take quizzes and request regrades. Organization staff and superusers administer courses and people across an institution. Departments at other institutions evaluate codePost to host it themselves.

## Product Purpose

codePost is where a course collects programming work, tests it automatically, has people review it, and returns feedback to students. It exists so that a large course can give every student specific feedback on their code without the logistics swallowing the teaching staff.

## Positioning

codePost began as the codepost.io commercial service. Rutgers took over the codebase, rebuilt and extended it, and released it as source-available software that any institution can host on its own infrastructure, so roster and student data stay with the institution.

## Operating Context

- An assignment moves through six states: draft, visible, preview, published, closed, archived. Releasing feedback is a separate decision from publishing.
- Graders claim work from a queue; nobody assigns submissions to graders.
- Sign-in is single sign-on where an organization configures it, otherwise email and password. A new instructor requests access and is approved by staff; there is no instant self-serve signup.
- The same deployment serves Rutgers courses and is the reference for self-hosted installs, so public pages must not assume Rutgers-only readers.

## Capabilities and Constraints

- Autograding: tests run on every submission in Docker sandboxes; Python and R environments are detected from instructor files and rebuilt automatically; partial credit; an in-browser shell.
- Code review: inline comments on code, Jupyter notebooks and PDFs; shared rubrics; anonymous grading; regrade requests.
- Quizzes: understanding-check questions generated from each student's own submission, reviewed by the instructor before students see them, with Safe Exam Browser lockdown and per-student accommodations. The instructor is the author and answers for every question; questions are not labeled by how they were drafted, and disclosing AI use to students is the instructor's call.
- AI and agents: AI-assisted grading suggestions, and an MCP endpoint that lets an instructor manage a course from Claude. Students appear to the agent as pseudonyms, and destructive operations need a human approval.
- Programmatic access: REST API, Python and TypeScript SDKs, webhooks.
- Organizations, sections, rosters, gradebook, audit log.

## Brand Commitments

- Name: codePost, written with a lowercase c and capital P, the "Post" in bold where the wordmark is set.
- License: Rutgers Non-Commercial License. Free for educational and other non-commercial use; commercial use is not permitted.
- Source lives under the rutgers-lcsr organization on GitHub.
- Contact: codepost@cs.rutgers.edu.

## Evidence on Hand

- University logos (Boston University, Caltech, Princeton, Iowa, UC San Diego, Cornell) in `src/img/landing/compressed/logos/`, and instructor testimonials in `src/components/landing/newlanding/Testimonial.tsx`. Both date from the codepost.io era. Owner decision (2026-12-07): keep them, presented as the platform's history, not as endorsements of the current release.
- An interactive demo at `/demo` (grader, student, admin and grader-console views).
- In-app documentation at `/docs`, with screenshots of the real app in `public/assets/docs/`.
- No usage numbers, benchmarks or current-release testimonials exist. Do not invent them.

## Product Principles

1. The instructor decides. Automation and AI propose; a person publishes.
2. Student data stays with the institution, and student identity stays out of anything an AI agent reads.
3. Say what happens. A state, a button or a setting names its consequence in words.
4. Built for the large course: hundreds of submissions and a team of graders are the normal case.

## Accessibility & Inclusion

WCAG 2.2 AA. The app is audited against the Rutgers accessibility report, and contrast and heading-order regressions are treated as bugs.
