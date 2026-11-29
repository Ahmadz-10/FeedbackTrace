/** TF-IDF + multinomial logistic regression baseline for labelled training data. */
export class TfidfLogisticRegression {
  private vocabulary = new Map<string, number>();
  private idf: number[] = [];
  private weights: number[][] = [];
  private biases: number[] = [];
  private classes: string[] = [];

  private tokens(text: string): string[] {
    return text.toLocaleLowerCase('id').match(/[\p{L}\p{N}]+/gu) ?? [];
  }

  private vectorize(text: string): number[] {
    const tokens = this.tokens(text);
    const counts = new Map<number, number>();
    for (const token of tokens) {
      const id = this.vocabulary.get(token);
      if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const vector = this.idf.map((weight, index) => ((counts.get(index) ?? 0) / (tokens.length || 1)) * weight);
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
    return vector.map((value) => value / norm);
  }

  fit(texts: string[], labels: string[], epochs = 250, learningRate = 0.08, l2 = 0.001): this {
    if (!texts.length || texts.length !== labels.length) {
      throw new Error('Texts and labels must have equal non-zero lengths.');
    }
    if (texts.some((text) => typeof text !== 'string') || labels.some((label) => typeof label !== 'string' || !label.trim())) {
      throw new Error('Training texts and labels must be valid strings.');
    }
    if (!Number.isInteger(epochs) || epochs < 1 || !Number.isFinite(learningRate) || learningRate <= 0
      || !Number.isFinite(l2) || l2 < 0) {
      throw new Error('Epochs, learning rate and regularization must be valid positive values.');
    }

    this.classes = [...new Set(labels)].sort();
    const documentFrequency = new Map<string, number>();
    texts.forEach((text) => new Set(this.tokens(text)).forEach((token) =>
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1),
    ));
    this.vocabulary = new Map([...documentFrequency.keys()].sort().map((token, index) => [token, index]));
    if (!this.vocabulary.size) throw new Error('Cannot train TF-IDF baseline: the token vocabulary is empty.');

    this.idf = [...this.vocabulary.keys()].map((token) =>
      Math.log((1 + texts.length) / (1 + (documentFrequency.get(token) ?? 0))) + 1,
    );
    const vectors = texts.map((text) => this.vectorize(text));
    this.weights = this.classes.map(() => Array(this.vocabulary.size).fill(0));
    this.biases = this.classes.map(() => 0);

    for (let epoch = 0; epoch < epochs; epoch++) {
      for (let row = 0; row < vectors.length; row++) {
        const logits = this.weights.map((weights, classIndex) =>
          this.biases[classIndex] + weights.reduce((sum, value, featureIndex) => sum + value * vectors[row][featureIndex], 0),
        );
        const max = Math.max(...logits);
        const exponentials = logits.map((value) => Math.exp(value - max));
        const total = exponentials.reduce((sum, value) => sum + value, 0);
        const probabilities = exponentials.map((value) => value / total);
        const expected = this.classes.indexOf(labels[row]);

        this.weights.forEach((weights, classIndex) => {
          const error = probabilities[classIndex] - (classIndex === expected ? 1 : 0);
          weights.forEach((value, featureIndex) => {
            weights[featureIndex] = value - learningRate * (error * vectors[row][featureIndex] + l2 * value);
          });
          this.biases[classIndex] -= learningRate * error;
        });
      }
    }
    return this;
  }

  predictProba(text: string): Array<{ label: string; probability: number }> {
    if (!this.classes.length) throw new Error('Classifier has not been trained.');
    const vector = this.vectorize(text);
    const logits = this.weights.map((weights, classIndex) =>
      this.biases[classIndex] + weights.reduce((sum, value, index) => sum + value * vector[index], 0),
    );
    const max = Math.max(...logits);
    const exponentials = logits.map((value) => Math.exp(value - max));
    const total = exponentials.reduce((sum, value) => sum + value, 0);
    return this.classes.map((label, index) => ({ label, probability: exponentials[index] / total }));
  }

  predict(text: string): string {
    const probabilities = this.predictProba(text);
    return probabilities.reduce((best, current) => current.probability > best.probability ? current : best).label;
  }

  predictMany(texts: string[]): string[] {
    return texts.map((text) => this.predict(text));
  }
}
