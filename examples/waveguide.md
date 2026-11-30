# 带材导波：截面虚功与波数方程

横截面为 $S$，轮廓为 $\partial S$。对每个允许的虚位移，动力平衡要求：

$$
\underbrace{\int_S \delta\mathbf u^\mathsf T \rho\ddot{\mathbf u}\,\mathrm dS}_{\text{惯性项}}
+
\underbrace{\int_S \delta\boldsymbol\varepsilon^\mathsf T\boldsymbol\sigma\,\mathrm dS}_{\text{内部应力虚功}}
=
\underbrace{\int_{\partial S}\delta\mathbf u^\mathsf T\boldsymbol\tau\,\mathrm d\ell}_{\text{侧表面牵引虚功}} .
$$

用 $e^{i(kz-\omega t)}$ 表示轴向传播与时间变化。空载时，组装后的方程为：

\[
\bigl(\mathbf K_1+ik\mathbf K_2+k^2\mathbf K_3-\omega^2\mathbf M\bigr)\mathbf U=\mathbf 0 .
\]

相速度为 \(c_p=\frac{\omega}{k}\)。对照排版：

$$\begin{bmatrix}0&I\\-D_0&-iK_2\end{bmatrix}$$
