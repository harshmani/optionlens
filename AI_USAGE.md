# AI Usage

AI tools were used to help build and review this assignment. I reviewed the generated work and corrected it when it did not match the code or the observed behavior.

## Useful prompts used

These summarize the prompts I used during the work:

1. **Build OptionLens from the Part A assignment.** Implement the options chain upload, strategy builder, pricing engine, results, authentication, persistence, explanation provider, tests, and Docker setup in TypeScript.
2. **Make the project UI professional and simple.** Improve the page layout and make the option-chain upload flow easy to use.
3. **Add an Excel-friendly upload template.** Provide a downloadable CSV with the required headers, explain that the user must save the edited file as CSV, and validate uploaded rows.
4. **Review the supplied Part B fills code.** Explain each position, P&L, and charges bug in plain English, rank the risks, and add a test for the most dangerous issue.
5. **Answer Part C in natural language.** Base the answers on the project, include sources for the volatility-skew research, and keep to the assignment's word limits.

## A place where AI was wrong

When Docker Compose printed that the images were built and the containers were created, AI initially described the app as started. That was too confident: those messages did not prove the services were healthy or that the website was listening. I noticed the mistake when `localhost:3001` returned `ERR_CONNECTION_REFUSED`. I corrected the guidance to check `docker compose ps` and `docker compose logs`, and explained that the Docker engine also needed to be running and accessible. The Compose configuration is valid and the images built, but the containers still need a successful health check before I can say the app runs end to end on this machine.

## Verification note

AI helped draft `REVIEW.md`, `ANSWERS.md`, and this file. I should reread them, confirm that I can explain the calculations and assumptions, and adjust the wording so it reflects my own understanding before submission.
