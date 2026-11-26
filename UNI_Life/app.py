"""UNI Life. Start with:  python app.py   then open http://127.0.0.1:5000"""

import os

from uni_life import create_app

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"\n  UNI Life is running at http://127.0.0.1:{port}   (Ctrl+C to stop)\n")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
