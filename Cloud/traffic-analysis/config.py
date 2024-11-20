from pydantic import BaseSettings

class Settings(BaseSettings):
    PROJECT_ID: str
    BUCKET_NAME: str
    DB_CONNECTION: str
    
    class Config:
        env_file = ".env"

settings = Settings()