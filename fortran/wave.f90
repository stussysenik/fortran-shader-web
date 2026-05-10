! wave.f90 - The Great Wave Generator
! Computes the iconic Hokusai wave at 5 levels of simplification
! Outputs JSON array of wave mesh points for each iteration

program wave_generator
  use iso_fortran_env, only: stdout => output_unit
  implicit none

  integer, parameter :: n_points = 300
  integer, parameter :: wp = selected_real_kind(15, 307)

  real(wp), allocatable :: x(:), y(:), y_foam(:)
  real(wp) :: pi, phase, amplitude, freq
  real(wp) :: dx, foam_amp, foam_freq, detail_factor
  integer  :: i, iter, n_foam_peaks
  character(len=16) :: iter_name(5)

  pi = 4.0_wp * atan(1.0_wp)
  allocate(x(n_points), y(n_points), y_foam(n_points))

  iter_name(1) = "original"
  iter_name(2) = "simplified"
  iter_name(3) = "geometric"
  iter_name(4) = "moma_tote"
  iter_name(5) = "universal"

  ! Generate x coordinates once: normalized [0, 1]
  dx = 1.0_wp / real(n_points - 1, wp)
  do i = 1, n_points
    x(i) = real(i - 1, wp) * dx
  end do

  write(stdout, '(A)') '{'
  write(stdout, '(A)') '  "waves": ['

  ! ---- Iteration 1: Original Hokusai (full detail) ----
  iter = 1
  detail_factor = 1.0_wp
  amplitude = 0.35_wp
  freq = 3.0_wp
  n_foam_peaks = 9
  foam_amp   = 0.08_wp
  foam_freq  = 22.0_wp
  phase = pi * 0.4_wp
  call compute_wave(x, y, y_foam, n_points, amplitude, freq, phase, &
                    foam_amp, foam_freq, n_foam_peaks, detail_factor)
  call output_iteration(iter_name(iter), x, y, y_foam, n_points, .false.)

  ! ---- Iteration 2: Simplified (less foam, fewer harmonics) ----
  iter = 2
  detail_factor = 0.7_wp
  amplitude = 0.33_wp
  freq = 2.6_wp
  n_foam_peaks = 6
  foam_amp   = 0.05_wp
  foam_freq  = 17.0_wp
  phase = pi * 0.42_wp
  call compute_wave(x, y, y_foam, n_points, amplitude, freq, phase, &
                    foam_amp, foam_freq, n_foam_peaks, detail_factor)
  write(stdout, '(A)') '    ,'
  call output_iteration(iter_name(iter), x, y, y_foam, n_points, .false.)

  ! ---- Iteration 3: Geometric (harder edges, minimal foam) ----
  iter = 3
  detail_factor = 0.4_wp
  amplitude = 0.30_wp
  freq = 2.2_wp
  n_foam_peaks = 3
  foam_amp   = 0.025_wp
  foam_freq  = 11.0_wp
  phase = pi * 0.44_wp
  call compute_wave(x, y, y_foam, n_points, amplitude, freq, phase, &
                    foam_amp, foam_freq, n_foam_peaks, detail_factor)
  write(stdout, '(A)') '    ,'
  call output_iteration(iter_name(iter), x, y, y_foam, n_points, .false.)

  ! ---- Iteration 4: MoMA Tote Bag (smooth iconic curve) ----
  iter = 4
  detail_factor = 0.2_wp
  amplitude = 0.28_wp
  freq = 1.9_wp
  n_foam_peaks = 2
  foam_amp   = 0.012_wp
  foam_freq  = 6.0_wp
  phase = pi * 0.46_wp
  call compute_wave(x, y, y_foam, n_points, amplitude, freq, phase, &
                    foam_amp, foam_freq, n_foam_peaks, detail_factor)
  write(stdout, '(A)') '    ,'
  call output_iteration(iter_name(iter), x, y, y_foam, n_points, .false.)

  ! ---- Iteration 5: Universal Symbol (pure abstract wave arc) ----
  iter = 5
  detail_factor = 0.05_wp
  amplitude = 0.26_wp
  freq = 1.6_wp
  n_foam_peaks = 0
  foam_amp   = 0.0_wp
  foam_freq  = 0.0_wp
  phase = pi * 0.48_wp
  call compute_wave(x, y, y_foam, n_points, amplitude, freq, phase, &
                    foam_amp, foam_freq, n_foam_peaks, detail_factor)
  write(stdout, '(A)') '    ,'
  call output_iteration(iter_name(iter), x, y, y_foam, n_points, .true.)

  write(stdout, '(A)') '  ]'
  write(stdout, '(A)') '}'

  deallocate(x, y, y_foam)

contains

  ! Compute the wave profile with multi-harmonic synthesis
  subroutine compute_wave(x, y, foam, n, amp, base_freq, ph, &
                           f_amp, f_freq, n_foam, detail)
    real(wp), intent(in)  :: x(:)
    real(wp), intent(out) :: y(:), foam(:)
    integer,  intent(in)  :: n
    real(wp), intent(in)  :: amp, base_freq, ph, f_amp, f_freq, detail
    integer,  intent(in)  :: n_foam

    real(wp) :: h1, h2, h3, env, foam_env, t
    integer  :: i

    do i = 1, n
      t = x(i)

      ! Multi-harmonic wave body
      h1 = sin(base_freq * pi * t + ph) * detail
      h2 = 0.3_wp * sin(2.0_wp * base_freq * pi * t + ph * 1.3_wp) * detail
      h3 = 0.15_wp * sin(3.0_wp * base_freq * pi * t + ph * 1.7_wp) * detail

      ! Asymmetric envelope: wave launches from flat and peaks near x=0.35
      if (t < 0.08_wp) then
        env = 0.0_wp
      else if (t < 0.35_wp) then
        env = ((t - 0.08_wp) / 0.27_wp) ** 0.6_wp
      else
        env = exp(-3.5_wp * (t - 0.35_wp))
      end if

      y(i) = env * amp * (h1 + h2 + h3)

      ! Foam detail on the crest (only where wave is high)
      if (n_foam > 0 .and. t > 0.12_wp .and. t < 0.6_wp .and. detail > 0.05_wp) then
        foam_env = min(env * 3.0_wp, 1.0_wp) * detail
        foam(i) = foam_env * f_amp * sin(f_freq * pi * t + ph * 2.1_wp)
      else
        foam(i) = 0.0_wp
      end if
    end do
  end subroutine compute_wave

  ! Output a single iteration as JSON
  subroutine output_iteration(name, x, y, foam, n, is_last)
    character(len=*), intent(in) :: name
    real(wp),         intent(in) :: x(:), y(:), foam(:)
    integer,          intent(in) :: n
    logical,          intent(in) :: is_last

    integer :: i, ios
    character(len=64) :: fmt_body, fmt_final

    fmt_body = '(A, F7.4, A, F8.5, A, F7.4, A)'
    fmt_final = '(A, F7.4, A, F8.5, A, F7.4, A)'

    write(stdout, '(3A)') '    {"name":"', trim(name), '","points":['
    do i = 1, n
      if (i < n) then
        write(stdout, fmt_body, iostat=ios) &
          '[', x(i), ',', y(i), ',', foam(i), '],'
      else
        write(stdout, fmt_final, iostat=ios) &
          '[', x(i), ',', y(i), ',', foam(i), ']'
      end if
      if (ios /= 0) exit
    end do
    write(stdout, '(A)', advance='no') '    ]}'
  end subroutine output_iteration

end program wave_generator
