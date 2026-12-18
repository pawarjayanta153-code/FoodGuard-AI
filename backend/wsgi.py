from backend.app import create_app
from backend.init_db import initialize_database

app = create_app()
initialize_database(app)
