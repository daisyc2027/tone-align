# Import all models here so SQLAlchemy registers them with Base before create_all() is called.
from app.models.profile import UserProfile            # noqa: F401
from app.models.session import ToneSession            # noqa: F401
from app.models.training import TrainingResult        # noqa: F401
from app.models.calibration import CalibrationSample  # noqa: F401
