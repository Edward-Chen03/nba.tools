<h1 align="center"> NBA.Tools </h1> <br>

## Introduction

nba.tools is an NBA analytics platform with player, team and game statistics for every season since 1993-94, updated automatically every morning. It features customizable data visualizations, player comparisons and probability predictions for a player's next game. It is a full rebuild of [the original MERN version](https://github.com/Edward-Chen03/nba.tools-outdated-).

## Features/Specifications

Features
- Games: scores, box scores and the schedule for any date
- Standings for every season
- Players: search current and former players, with career tables and game logs
- Explorer: plot any statistic against any other, or add several together
- Compare: any two players, in any season or over their careers, with the leader in each category highlighted
- Foresight: the chance a player reaches a number in their next game, for one stat or several combined

Specifications
- TypeScript/CSS
- Next.js and React
- Turso (SQLite)
- GitHub Actions
- Vercel

## Installation

If you would like to run this application locally, please download the repository (Node 22.9 or newer is needed) and run npm install, npm run backfill, npm run ingest and then npm run dev. No accounts or keys are needed: without a database, the statistics are saved to a local file of about 95 MB.

To use a Turso database instead, add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to a .env file before running the commands.

## What I Learned

- Database Design & Management: Moved from MongoDB to a relational SQLite database on Turso, with over 860,000 box score lines and season totals calculated ahead of time to keep pages fast.

- Data Pipelines: Built scripts that load three decades of box scores, find incomplete games and repair them from a second source.

- Automation: Used GitHub Actions to collect new games, rosters and injuries every day, catching up on its own after a missed run.

- Interactive Data Visualization: Built responsive SVG charts without a charting library, with every view saved in the URL so it can be shared.

- Statistical Modeling: Replaced a slow machine learning service with a negative binomial model that answers instantly, and tested it on 27,776 player-games it had not seen.

## Disclaimer

nba.tools isn't affiliated with or endorsed by the NBA or ESPN. Statistics come from ESPN and [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) (CC BY 4.0). Some games before 2021-22 have missing or incomplete box scores. Foresight is for interest, not betting.
