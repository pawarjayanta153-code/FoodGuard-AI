from __future__ import annotations

import os

from backend.app import create_app
from backend.init_db import initialize_database

app = create_app()


if __name__ == "__main__":
    initialize_database(app)
    app.run(host="127.0.0.1", port=int(os.getenv("API_PORT", "5001")), debug=False, threaded=True)
