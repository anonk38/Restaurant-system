# PythonAnywhere WSGI entry point.
# In the PythonAnywhere "Web" tab -> WSGI configuration file, put exactly this
# (change the path to where you cloned the project):
#
#   import sys
#   path = '/home/YOURUSERNAME/ghoroa'
#   if path not in sys.path:
#       sys.path.insert(0, path)
#   from wsgi import application
#
import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
os.chdir(BASE_DIR)

from app import app as application  # noqa: E402
