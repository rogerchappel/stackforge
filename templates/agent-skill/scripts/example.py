#!/usr/bin/env python3
"""Example command. Replace it with what your skill does."""
import argparse


def greet(name: str) -> str:
    return f"Hello, {name}!"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name")
    print(greet(parser.parse_args().name))
