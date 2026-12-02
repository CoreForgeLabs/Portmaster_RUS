package utils

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestOnceAgain(t *testing.T) {
	t.Parallel()

	oa := OnceAgain{}
	var testWg sync.WaitGroup

	// One execution should gobble up the whole batch.
	//
	// A round may well be served by more than one execution: the 100 goroutines are
	// spawned by the loop below, and the ones that are scheduled only after the
	// first execution has finished - which takes 10ms - legitimately start a new
	// batch. Both properties that matter are still checked: the function must never
	// run twice at the same time, and a round must never pass without any execution
	// at all. Pinning the round to exactly one execution instead made the test
	// report "concurrent execution!" on a loaded machine without anything being
	// wrong.
	for round := range 10 {
		var (
			executions int32
			inFlight   atomic.Int32
		)

		testWg.Add(100)
		for range 100 {
			go func() {
				oa.Do(func() {
					if inFlight.Add(1) != 1 {
						t.Errorf("concurrent execution!")
					}
					defer inFlight.Add(-1)

					atomic.AddInt32(&executions, 1)
					time.Sleep(10 * time.Millisecond)
				})
				testWg.Done()
			}()
		}
		testWg.Wait()

		if executions == 0 {
			t.Errorf("no execution in round %d", round)
		}
	}

	// Continuous use with re-execution. About 10 executions are expected: one
	// caller arrives every 1ms while a single execution takes 10ms.
	var execs, batchedExecs uint32
	testWg.Add(100)
	for range 100 {
		go func() {
			oa.Do(func() {
				atomic.AddUint32(&execs, 1)
				time.Sleep(10 * time.Millisecond)
				// Callers that arrived during the execution are queued in the
				// waiters counter by now: if nobody is, this execution was not
				// shared with anybody and was therefore not a batch.
				if atomic.LoadInt32(&oa.waiters) > 1 {
					atomic.AddUint32(&batchedExecs, 1)
				}
			})
			testWg.Done()
		}()

		time.Sleep(1 * time.Millisecond)
	}

	testWg.Wait()

	// The exact count depends on how the goroutines get scheduled and how fine
	// grained the platform timers are (a 10ms sleep takes about 15ms on Windows),
	// so the number itself is not pinned down. What is checked is that the calls
	// are bundled instead of being served one by one, and that the execution is
	// repeated afterwards:
	//
	//   - a run without bundling would execute the function once per call: 100;
	//   - a run that bundles everything into a single execution would report 1 and
	//     therefore still be a regression (the callers keep arriving);
	//   - an execution that no other caller shares is not a batch, so at least one
	//     of the executions must have been shared by concurrent callers.
	//
	// The waiters counter is used instead of a time based margin, so that a loaded
	// machine does not turn the check into a coin flip. The strict, timing free
	// proof of the batching is TestOnceAgainWaitsForRunningCall.
	if execs < 2 {
		t.Errorf("expected the function to be re-executed after the first batch, got %d executions", execs)
	}
	if execs >= 100 {
		t.Errorf("expected executions to be batched, but the function ran on every call (%d)", execs)
	}
	if batchedExecs == 0 {
		t.Errorf("no execution was shared by concurrent callers, the calls were not bundled at all (%d executions)", execs)
	}
}

// TestOnceAgainWaitsForRunningCall pins the property the batching relies on,
// without any timing assumption: while one call is executing the function, every
// other call has to wait for that execution to finish and must not execute the
// function again. Afterwards the next call executes it again.
func TestOnceAgainWaitsForRunningCall(t *testing.T) {
	t.Parallel()

	const callers = 20

	var (
		oa      OnceAgain
		execs   atomic.Int32
		running = make(chan struct{})
		unblock = make(chan struct{})
		wg      sync.WaitGroup
	)

	call := func() {
		defer wg.Done()

		oa.Do(func() {
			if execs.Add(1) > 1 {
				// A second execution is exactly the bug this test looks for. It
				// must not block on unblock, or the report would be a deadlock
				// instead of a failure.
				return
			}

			close(running)
			<-unblock
		})
	}

	wg.Add(1)
	go call()
	<-running // The first call is inside the function now.

	// The remaining callers arrive while the function is still running.
	for range callers - 1 {
		wg.Add(1)
		go call()
	}

	// Wait until all of them are queued: the waiters counter is the number of calls
	// that are inside the limiter and wait for the running execution, no timing is
	// involved in the check itself.
	deadline := time.Now().Add(10 * time.Second)
	for atomic.LoadInt32(&oa.waiters) < callers {
		if time.Now().After(deadline) {
			t.Fatalf("only %d of %d calls are waiting for the running execution", atomic.LoadInt32(&oa.waiters), callers)
		}
		time.Sleep(time.Millisecond)
	}

	// None of the waiting calls may run the function: the runner is still inside it.
	if got := execs.Load(); got != 1 {
		t.Fatalf("the function ran %d times while the first call was still executing it, expected exactly one execution", got)
	}

	close(unblock)
	wg.Wait()

	if got := execs.Load(); got != 1 {
		t.Fatalf("the function ran %d times for one batch of %d calls, expected exactly one execution", got, callers)
	}

	// Once the batch is done, the next call executes the function again: that is
	// what "once again" means, and it must not be lost by the reset of the batch.
	var again atomic.Int32
	oa.Do(func() { again.Add(1) })
	if got := again.Load(); got != 1 {
		t.Fatalf("the call after the batch executed the function %d times, expected once", got)
	}
	// The function of the batch itself may not run again: it was served by the
	// single execution above.
	if got := execs.Load(); got != 1 {
		t.Fatalf("the function of the batch ran %d times, expected exactly one execution", got)
	}
}
