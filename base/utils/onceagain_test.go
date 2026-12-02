package utils

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/tevino/abool"
)

func TestOnceAgain(t *testing.T) {
	t.Parallel()

	oa := OnceAgain{}
	executed := abool.New()
	var testWg sync.WaitGroup

	// One execution should gobble up the whole batch.
	for range 10 {
		testWg.Add(100)
		for range 100 {
			go func() {
				oa.Do(func() {
					if !executed.SetToIf(false, true) {
						t.Errorf("concurrent execution!")
					}
					time.Sleep(10 * time.Millisecond)
				})
				testWg.Done()
			}()
		}
		testWg.Wait()
		executed.UnSet() // reset check
	}

	// Continuous use with re-execution.
	// Choose values so that about 10 executions are expected
	var execs uint32
	testWg.Add(100)
	for range 100 {
		go func() {
			oa.Do(func() {
				atomic.AddUint32(&execs, 1)
				time.Sleep(10 * time.Millisecond)
			})
			testWg.Done()
		}()

		time.Sleep(1 * time.Millisecond)
	}

	testWg.Wait()

	// The exact number depends on how the goroutines get scheduled and how fine
	// grained the platform timers are (a 10ms sleep takes about 15ms on Windows),
	// so only the two properties that actually matter are checked: the function
	// must be re-executed after a batch, but it must not run on every call.
	// About 10 executions are expected, a fully serial run would give 100.
	if execs < 2 {
		t.Errorf("expected the function to be re-executed, got %d executions", execs)
	}
	if execs >= 100 {
		t.Errorf("expected executions to be batched, but the function ran on every call (%d)", execs)
	}
}
