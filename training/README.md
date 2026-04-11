# Hyper4 CNN Training

Train a CNN-based agent to play Hyper4 using evolutionary strategies. Built on TensorFlow.js so trained models run directly in the browser — no server-side inference needed.

## Approach

### Why Evolutionary?

Traditional supervised learning requires labeled "correct moves", which don't exist for a novel game. Reinforcement learning (PPO, DQN) is powerful but complex to tune and requires a differentiable reward signal. Evolutionary strategies sidestep both problems:

- Maintain a **population** of CNN agents, each with different weights
- Let them **compete** against each other and against random agents
- **Select** the best performers (highest win rate)
- **Mutate** the survivors (add Gaussian noise to weights) to produce the next generation
- Repeat

This is conceptually simple, trivially parallelizable, and produces robust agents because they're always trained against a diverse set of opponents.

### State Encoding

The board is encoded as a `[5, 5, 5]` tensor — 5 binary feature planes over the 5x5 grid:

| Plane | Meaning |
|-------|---------|
| 0 | Current player's pieces |
| 1 | Next player's pieces |
| 2 | Player +2's pieces |
| 3 | Player +3's pieces |
| 4 | Phase flag (all 1s if moving, all 0s if placing) |

The encoding is **relative to the current player**, so the network learns one strategy that works regardless of player slot.

### Action Space

- **Place**: 25 actions (one per cell)
- **Move**: 600 actions (4 own pieces x 24 possible destinations, encoded as 25 source cells x 24 targets)
- Total: 625 action indices

The network outputs probabilities over all 625 actions. Invalid actions are masked to zero before sampling.

### Network Architecture

A deliberately small CNN (fast browser inference):

```
Input [5, 5, 5]
  -> Conv2D 16 filters 3x3 ReLU (same padding)
  -> Conv2D 32 filters 3x3 ReLU (same padding)
  -> Flatten
  -> Dense 64 ReLU
  -> Dense 625 softmax
```

## Getting Started

```bash
cd training
npm install
```

### Run Tests

```bash
npm test
```

### Train

```bash
npm run train
```

This runs the evolutionary training loop. Default parameters:
- Population: 20 agents
- Games per evaluation: 50
- Generations: 100
- Mutation rate (sigma): 0.1
- Top K survivors: 5

Output: trained model saved to `models/` in TensorFlow.js format.

### Evaluate

```bash
npm run evaluate
```

Runs the best saved model against random agents and prints win rates.

## Experimenting

### Tuning Evolution Parameters

Edit `src/train.ts` to adjust:
- **Population size**: Larger = more exploration, slower per generation
- **Sigma (mutation rate)**: Start with 0.1. Too high = random walk, too low = stuck in local optima
- **Top K**: How many survivors per generation. K=1 is very aggressive selection
- **Games per eval**: More games = more accurate fitness estimate, slower evaluation

### Suggested Experiments

1. **Baseline**: Train with defaults, observe if win rate against random exceeds 25% (the random baseline for 4 players)
2. **Sigma sweep**: Try sigma values 0.01, 0.05, 0.1, 0.2. Plot win rate vs generation for each
3. **Population scaling**: Compare population 10 vs 50 vs 100
4. **Opponent mix**: Change the ratio of random vs population opponents during evaluation
5. **Architecture**: Try adding a third conv layer or changing filter counts
6. **Self-play only**: Evaluate exclusively against other population members (no random agents)

### Using a Trained Model in the Browser

Trained models are saved as TensorFlow.js `LayersModel` format (`model.json` + weight shards in `models/`). To use in the game:

1. Copy the model files to `public/models/`
2. Load with `tf.loadLayersModel('/models/model.json')`
3. The `CnnAgent` class handles encoding, inference, and action decoding

## Project Structure

```
training/
├── src/
│   ├── encoding.ts      # State/action encoding for the CNN
│   ├── model.ts         # CNN architecture definition
│   ├── cnn-agent.ts     # Agent implementation using a CNN model
│   ├── evolve.ts        # Evolutionary training loop
│   ├── train.ts         # CLI entry point for training
│   └── evaluate.ts      # CLI entry point for evaluation
├── tests/
│   ├── encoding.test.ts # State/action encoding tests
│   └── cnn-agent.test.ts # CNN agent integration tests
├── models/              # Saved trained models
├── package.json
└── tsconfig.json
```
