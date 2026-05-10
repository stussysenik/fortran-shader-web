# Build the Fortran wave generator binary
# Outputs JSON wave mesh data for 5 simplification iterations

FC := gfortran
FFLAGS := -O3 -Wall -Wextra
SRC := wave.f90
OUT := _build/wave_generator

.PHONY: all clean run

all: $(OUT)

$(OUT): $(SRC)
	@mkdir -p _build
	$(FC) $(FFLAGS) -o $@ $<

run: $(OUT)
	./$(OUT)

clean:
	rm -rf _build
