#!/usr/bin/python3
"""Inactive shared-deadline candidate; requires its separate reviewed V5 descriptor."""
import importlib.util
import json
import pathlib
import sys

path = pathlib.Path(__file__).with_name('dao-sc10-funding-222-controller.py')
spec = importlib.util.spec_from_file_location('funding_v6_controller', path)
controller = importlib.util.module_from_spec(spec)
spec.loader.exec_module(controller)
controller.select_ttl720_v6_candidate()

if __name__ == '__main__':
    try:
        raise SystemExit(controller.main())
    except (controller.Halt, OSError, ValueError, KeyError, KeyboardInterrupt) as error:
        print(json.dumps({'status': 'STOP', 'reason': str(error) if isinstance(error, controller.Halt) else type(error).__name__, 'recovery': controller.STOP}), file=sys.stderr)
        raise SystemExit(1)
