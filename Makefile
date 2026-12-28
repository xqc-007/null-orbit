.PHONY: demo rebuild check
demo:
	python3 pack.py

rebuild:
	blood build null_orbit --target wasm32-unknown-unknown --emit cdylib -o orbit.wasm
	python3 pack.py

check:
	blood check
	blood test
	blood lint
	node verify.mjs
