# UNI Life

A cozy study, spending and wellbeing companion built with Flask.

## Run

    pip install -r requirements.txt
    python app.py

Open http://127.0.0.1:5000. Existing accounts and CSV data in `data/` keep working
(old plain-text passwords are upgraded to hashed ones on first login).

## Layout

    app.py                 entry point
    uni_life/              Flask app (accounts, storage, API, services/)
    templates/             one template per page + shared base and SVG sprite
    static/css/            tokens, base, components, pages
    static/js/lib/         small reusable modules (api, charts, pomodoro, ui…)
    static/js/pages/       one module per page
    data/                  per-user CSV/JSON files

## Shortcuts

`Ctrl/Cmd+K` or `/` quick actions · `G` then `T S E L O R ,` jump to a page ·
`A` add on this page · `Space` start/pause the timer on Study · `?` list.
