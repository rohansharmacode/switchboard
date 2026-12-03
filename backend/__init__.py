"""Load backend-only configuration before importing the service modules."""
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name('.env'))
